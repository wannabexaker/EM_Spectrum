import { describe, it, expect } from 'vitest'
import { FOURIER_PRESETS, SQUARE_FUNDAMENTAL_HZ, defaultComposition, getPreset } from './presets'
import { activeFrequencies, planWindow } from './timeScale'
import { F_MAX, F_MIN } from '@/lib/zoom/logMapper'
import type { Composition } from '@/types/fourier'

function expectValid(comp: Composition) {
  const ids = comp.components.map(c => c.id)
  expect(new Set(ids).size).toBe(ids.length)
  for (const c of comp.components) {
    expect(c.freqHz).toBeGreaterThanOrEqual(F_MIN)
    expect(c.freqHz).toBeLessThanOrEqual(F_MAX)
    expect(c.amp).toBeGreaterThan(0)
    expect(c.amp).toBeLessThanOrEqual(1)
    expect(c.phaseRad).toBeGreaterThan(-Math.PI)
    expect(c.phaseRad).toBeLessThanOrEqual(Math.PI)
    expect(c.enabled).toBe(true)
    // The fitted work band shows every wave.
    expect(c.freqHz).toBeGreaterThanOrEqual(comp.workBand.minHz)
    expect(c.freqHz).toBeLessThanOrEqual(comp.workBand.maxHz)
  }
  expect(comp.dc).toBe(0)
  const plan = planWindow(activeFrequencies(comp.components))!
  expect(plan.tooWide).toBe(false)
  expect(plan.grid.n / plan.spanCycles).toBeGreaterThanOrEqual(10)
}

describe('fourier presets', () => {
  it('every preset is a valid, drawable composition with ≥ 10 samples per fastest period', () => {
    expect(FOURIER_PRESETS.map(p => p.id)).toEqual(['square', 'beats', 'white-light'])
    for (const p of FOURIER_PRESETS) {
      expectValid(p.build())
      expect(getPreset(p.id)).toBe(p)
    }
    expectValid(defaultComposition())
  })

  it('square uses odd harmonics at 1/n', () => {
    const comp = getPreset('square')!.build()
    comp.components.forEach((c, i) => {
      const n = 2 * i + 1
      expect(c.freqHz).toBeCloseTo(n * SQUARE_FUNDAMENTAL_HZ, 0)
      expect(c.amp).toBeCloseTo(1 / n, 12)
    })
  })

  it('white light is deterministic and spans the visible range', () => {
    const a = getPreset('white-light')!.build()
    const b = getPreset('white-light')!.build()
    expect(a).toEqual(b)
    expect(a.components).toHaveLength(40)
    expect(a.components[0].freqHz).toBeCloseTo(400e12, 0)
    expect(a.components[39].freqHz).toBeCloseTo(790e12, 0)
    expect(new Set(a.components.map(c => c.phaseRad.toFixed(6))).size).toBeGreaterThan(30)
  })

  it('build returns a fresh object each time', () => {
    const a = getPreset('beats')!.build()
    a.components[0].amp = 0.1
    expect(getPreset('beats')!.build().components[0].amp).toBe(1)
  })
})
