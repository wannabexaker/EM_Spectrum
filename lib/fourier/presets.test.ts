import { describe, it, expect } from 'vitest'
import {
  AM_CARRIER_HZ, AM_DEPTH, AM_TONE_HZ, FOURIER_PRESETS, SQUARE_FUNDAMENTAL_HZ, defaultComposition, getPreset,
} from './presets'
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
}

/** Fits one sampled window: at least 10 samples per period of the fastest wave. */
function expectSampled(comp: Composition) {
  const plan = planWindow(activeFrequencies(comp.components))!
  expect(plan.tooWide).toBe(false)
  expect(plan.grid.n / plan.spanCycles).toBeGreaterThanOrEqual(10)
}

describe('fourier presets', () => {
  it('every preset is a valid composition with the texts the lab shows', () => {
    expect(FOURIER_PRESETS.map(p => p.id)).toEqual(['tone', 'square', 'beats', 'am', 'white-light'])
    for (const p of FOURIER_PRESETS) {
      expectValid(p.build())
      expect(getPreset(p.id)).toBe(p)
      for (const text of [p.title, p.teaser, p.caption, p.description]) expect(text.trim().length).toBeGreaterThan(3)
      expect(p.teaser.length).toBeLessThanOrEqual(60)
    }
    expectValid(defaultComposition())
  })

  it('all but AM radio fit one sampled window with ≥ 10 samples per fastest period', () => {
    for (const p of FOURIER_PRESETS) if (p.id !== 'am') expectSampled(p.build())
    expectSampled(defaultComposition())
  })

  it('the first example is the start screen', () => {
    expect(getPreset('tone')!.build()).toEqual(defaultComposition())
  })

  it('AM radio is a carrier with two equal sidebands one tone away, drawn as an envelope', () => {
    const comp = getPreset('am')!.build()
    const [carrier, lower, upper] = comp.components
    expect(carrier.freqHz).toBe(AM_CARRIER_HZ)
    expect(carrier.freqHz - lower.freqHz).toBe(AM_TONE_HZ)
    expect(upper.freqHz - carrier.freqHz).toBe(AM_TONE_HZ)
    expect(lower.amp).toBe(upper.amp)
    expect(lower.amp + upper.amp).toBeCloseTo(AM_DEPTH, 12)
    // Two periods of the tone hold thousands of carrier periods: more than a sampled window
    // can carry, so the scope draws it as min and max per pixel (lib/fourier/envelope.ts).
    const plan = planWindow(activeFrequencies(comp.components))!
    expect(plan.grid.durationS).toBeCloseTo(2 / AM_TONE_HZ, 12)
    expect(plan.spanCycles).toBeGreaterThan(4000)
    expect(plan.tooWide).toBe(true)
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
