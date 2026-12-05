import { describe, it, expect } from 'vitest'
import {
  clampInterval, freeFrequency, intervalToBand, panInterval, resolveTimeView, scopeRange, timeLimits, zoomIntervalAt,
} from './view'
import { columnExtents, extentsPeak } from './envelope'
import { defaultComposition, getPreset } from './presets'
import { activeFrequencies, planWindow } from './timeScale'
import type { FourierComponent } from '@/types/fourier'

const LIM = { lo: 0, hi: 100, minSpan: 1, maxSpan: 100 }
const wave = (freqHz: number, amp = 1): FourierComponent => ({ id: 'c', freqHz, amp, phaseRad: 0, enabled: true })

describe('interval zoom and pan (strip band, scope time window)', () => {
  it('zooming keeps the anchor point where it is', () => {
    const v = zoomIntervalAt({ min: 20, max: 60 }, 2, 30, LIM)
    expect(v.max - v.min).toBeCloseTo(20, 12)
    // 30 was a quarter of the way along, and still is.
    expect((30 - v.min) / (v.max - v.min)).toBeCloseTo(0.25, 12)
  })

  it('zooming in and back out by the same factor returns to the start', () => {
    const start = { min: 20, max: 60 }
    const back = zoomIntervalAt(zoomIntervalAt(start, 3, 47, LIM), 1 / 3, 47, LIM)
    expect(back.min).toBeCloseTo(start.min, 9)
    expect(back.max).toBeCloseTo(start.max, 9)
  })

  it('stops at the smallest and the largest width', () => {
    const inMax = zoomIntervalAt({ min: 20, max: 60 }, 1e6, 30, LIM)
    expect(inMax.max - inMax.min).toBeCloseTo(1, 12)
    expect(inMax.min).toBeLessThanOrEqual(30)
    expect(inMax.max).toBeGreaterThanOrEqual(30)
    expect(zoomIntervalAt({ min: 20, max: 60 }, 1e-6, 30, LIM)).toEqual({ min: 0, max: 100 })
  })

  it('panning keeps the width and stops at the edges', () => {
    expect(panInterval({ min: 20, max: 60 }, 10, LIM)).toEqual({ min: 30, max: 70 })
    expect(panInterval({ min: 20, max: 60 }, 500, LIM)).toEqual({ min: 60, max: 100 })
    expect(panInterval({ min: 20, max: 60 }, -500, LIM)).toEqual({ min: 0, max: 40 })
  })

  it('clampInterval repairs an interval that is too wide, too narrow or outside', () => {
    expect(clampInterval({ min: -50, max: 500 }, LIM)).toEqual({ min: 0, max: 100 })
    const tiny = clampInterval({ min: 50, max: 50.001 }, LIM)
    expect(tiny.max - tiny.min).toBeCloseTo(1, 12)
    expect(clampInterval({ min: 95, max: 115 }, LIM)).toEqual({ min: 80, max: 100 })
  })

  it('a work band never goes below 0 Hz', () => {
    const b = intervalToBand({ min: -5e6, max: 1e8 })
    expect(b.minHz).toBe(0)
    expect(b.maxHz).toBe(1e8)
  })
})

describe('time window of the scope', () => {
  const plan = (cs: FourierComponent[]) => planWindow(activeFrequencies(cs))!

  it('shows the whole pattern by default and lets you zoom to two periods of the fastest wave', () => {
    const p = plan(getPreset('square')!.build().components)
    const lim = timeLimits(p)
    expect(resolveTimeView(null, p)).toEqual({ min: 0, max: p.grid.durationS })
    expect(lim.minSpan).toBeCloseTo(2 / 150e6, 20)
    const zoomed = zoomIntervalAt(resolveTimeView(null, p), 1e9, 120e-9, lim)
    expect(zoomed.max - zoomed.min).toBeCloseTo(2 / 150e6, 18)
  })

  it('a stored view that no longer fits is pulled back inside the new pattern', () => {
    const p = plan([wave(100e6)])
    const v = resolveTimeView({ min: 250e-9, max: 290e-9 }, p)
    expect(v.min).toBeGreaterThanOrEqual(0)
    expect(v.max).toBeLessThanOrEqual(p.grid.durationS + 1e-18)
  })

  it('far-apart waves have a window too: nothing is refused', () => {
    const p = plan([wave(100e6), wave(5.6e14)])
    expect(p.tooWide).toBe(true)
    const v = resolveTimeView(null, p)
    expect(v.max).toBeCloseTo(30e-9, 15)
    expect(timeLimits(p).minSpan).toBeCloseTo(2 / 5.6e14, 22)
  })
})

describe('scopeRange: the vertical scale that makes strength visible', () => {
  it('stays at 1 for anything up to one full-strength wave, then grows in 1-2-5 steps', () => {
    expect(scopeRange(0)).toBe(1)
    expect(scopeRange(0.05)).toBe(1)
    expect(scopeRange(1)).toBe(1)
    expect(scopeRange(1.2)).toBe(2)
    expect(scopeRange(2)).toBe(2)
    expect(scopeRange(4.7)).toBe(5)
    expect(scopeRange(9)).toBe(10)
    expect(scopeRange(13)).toBe(20)
  })

  // The bug the owner reported on the phase-1 page: "after adding a frequency, changing its
  // strength has no visible effect". The scope scaled the curve to its own peak, so only
  // the shape could ever change, and "Add wave" put the new wave on the frequency of the
  // one already there, where it has no shape of its own.
  it('a lone wave at half strength is drawn half as tall', () => {
    const height = (amp: number) => {
      const peak = extentsPeak(columnExtents([wave(100e6, amp)], 0, 0, 30e-9, 300))
      return peak / scopeRange(peak)
    }
    expect(height(1)).toBeCloseTo(1, 3)
    expect(height(0.5)).toBeCloseTo(0.5, 3)
    expect(height(0.1)).toBeCloseTo(0.1, 3)
  })

  it('two waves on one frequency: the second one’s strength still changes the height', () => {
    const height = (amp: number) => {
      const peak = extentsPeak(columnExtents([wave(100e6, 1), wave(100e6, amp)], 0, 0, 30e-9, 300))
      return peak / scopeRange(peak)
    }
    expect(height(0.5)).toBeCloseTo(0.75, 3)
    expect(height(1)).toBeCloseTo(1, 3)
    expect(height(0.2)).not.toBeCloseTo(height(0.8), 1)
  })
})

describe('freeFrequency: where "Add wave" puts the new wave', () => {
  it('never lands on a wave that is already there', () => {
    const start = defaultComposition()
    const f = freeFrequency(start.components, start.workBand)
    expect(f).toBe(150e6)
    expect(start.components.some(c => c.freqHz === f)).toBe(false)
  })

  it('takes the middle of the widest empty stretch', () => {
    const band = { minHz: 0, maxHz: 200e6 }
    expect(freeFrequency([], band)).toBe(100e6)
    expect(freeFrequency([wave(20e6), wave(40e6)], band)).toBe(120e6)
    expect(freeFrequency([wave(100e6), wave(150e6)], band)).toBe(50e6)
  })

  it('keeps giving new frequencies as waves are added', () => {
    const band = { minHz: 0, maxHz: 200e6 }
    const cs: FourierComponent[] = [wave(100e6)]
    for (let i = 0; i < 20; i++) {
      const f = freeFrequency(cs, band)
      expect(cs.some(c => c.freqHz === f)).toBe(false)
      expect(f).toBeGreaterThan(0)
      expect(f).toBeLessThan(200e6)
      cs.push(wave(f))
    }
  })

  it('ignores waves outside the band and works in a narrow band', () => {
    const f = freeFrequency([wave(1e6), wave(5.6e14)], { minHz: 99e6, maxHz: 101e6 })
    expect(f).toBe(100e6)
    expect(freeFrequency([wave(100e6)], { minHz: 99e6, maxHz: 101e6 })).toBe(100.5e6)
  })
})
