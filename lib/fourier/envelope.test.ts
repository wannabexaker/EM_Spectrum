import { describe, it, expect } from 'vitest'
import { columnExtents, extentsPeak } from './envelope'
import { getPreset } from './presets'
import type { FourierComponent } from '@/types/fourier'

const wave = (freqHz: number, amp: number, phaseRad = 0, enabled = true): FourierComponent =>
  ({ id: 'c', freqHz, amp, phaseRad, enabled })

/** The truth by force: 240 samples per period of the fastest wave in every column. */
function brute(cs: FourierComponent[], dc: number, startS: number, durationS: number, cols: number) {
  const dt = durationS / cols
  const n = Math.max(64, Math.ceil(240 * Math.max(...cs.map(c => c.freqHz)) * dt))
  const lo = new Float64Array(cols)
  const hi = new Float64Array(cols)
  for (let c = 0; c < cols; c++) {
    let mn = Infinity
    let mx = -Infinity
    for (let i = 0; i <= n; i++) {
      const t = startS + (c + i / n) * dt
      let s = dc
      for (const k of cs) s += k.amp * Math.sin(2 * Math.PI * k.freqHz * t + k.phaseRad)
      if (s < mn) mn = s
      if (s > mx) mx = s
    }
    lo[c] = mn
    hi[c] = mx
  }
  return { lo, hi }
}

/** Worst shortfall and worst overshoot against the brute-force truth, as fractions of Σ amp. */
function compare(cs: FourierComponent[], durationS: number, cols: number, startS = 0, dc = 0) {
  const got = columnExtents(cs, dc, startS, durationS, cols)
  const truth = brute(cs, dc, startS, durationS, cols)
  const sum = cs.reduce((s, c) => s + c.amp, 0)
  let short = 0
  let over = 0
  for (let c = 0; c < cols; c++) {
    short = Math.max(short, truth.hi[c] - got.hi[c], got.lo[c] - truth.lo[c])
    over = Math.max(over, got.hi[c] - truth.hi[c], truth.lo[c] - got.lo[c])
  }
  return { short: short / sum, over: over / sum }
}

const square = getPreset('square')!.build().components
const white = getPreset('white-light')!.build().components
const far = [wave(10e6, 1), wave(1e9, 0.5)]
const am = getPreset('am')!.build().components
const beats = [wave(100e6, 1), wave(101e6, 1)]

// [name, waves, window, columns]. q = periods of the fastest wave inside one column.
const CASES: Array<[string, FourierComponent[], number, number]> = [
  ['square wave drawn as a line (q 0.05)', square, 300e-9, 900],
  ['beats drawn as a line (q 0.22)', beats, 2e-6, 900],
  ['10 MHz + 1 GHz at desktop width (q 0.33)', far, 300e-9, 900],
  ['white light at phone width (q 0.46)', white, 200e-15, 343],
  ['10 MHz + 1 GHz at phone width (q 0.87)', far, 300e-9, 343],
  ['square wave, 30 periods (q 1.5)', square, 3e-6, 300],
  ['white light, narrow (q 1.6)', white, 200e-15, 100],
  ['10 MHz + 1 GHz, in between (q 2)', far, 300e-9, 150],
  ['beats, in between (q 2)', beats, 2e-6, 100],
  ['10 MHz + 1 GHz, in between (q 5)', far, 300e-9, 60],
  ['white light, thumbnail (q 5.3)', white, 200e-15, 30],
  ['10 MHz + 1 GHz, band (q 15)', far, 300e-9, 20],
  ['AM radio (q 15)', am, 2 / 440, 300],
  ['square wave, 300 periods (q 45)', square, 30e-6, 100],
  ['AM radio (q 76)', am, 2 / 440, 60],
  ['square wave, 1000 periods (q 405)', square, 100e-6, 37],
]

describe('columnExtents: min and max of the signal per pixel column', () => {
  it.each(CASES)('%s: never above the truth, at most 1 %% short of it', (_name, cs, durationS, cols) => {
    const { short, over } = compare(cs, durationS, cols)
    // The brute-force truth itself stops 0.01 % short of a crest, hence the small allowance.
    expect(over).toBeLessThan(2e-4)
    expect(short).toBeLessThan(0.01)
  })

  it('two unrelated fast waves: still never above the truth, at most 4 % short', () => {
    const { short, over } = compare([wave(1e9 * Math.E, 1), wave(1e9 * Math.PI, 0.5)], 1e-6, 50)
    expect(over).toBeLessThan(2e-4)
    expect(short).toBeLessThan(0.04)
  })

  it('holds away from t = 0 and with a DC offset', () => {
    const { short, over } = compare(far, 60e-9, 120, 137e-9, 0.3)
    expect(over).toBeLessThan(2e-4)
    expect(short).toBeLessThan(0.01)
  })

  it('a wave far too fast to sample (100 MHz + green light) is a band of its own strength around the slow wave', () => {
    const slow = wave(100e6, 1)
    const cols = 600
    const T = 30e-9
    const e = columnExtents([slow, wave(5.6e14, 0.4)], 0, 0, T, cols)
    const line = columnExtents([slow], 0, 0, T, cols)
    for (let c = 0; c < cols; c++) {
      // 28 000 light periods per column: the extremes are the slow wave's, plus and minus 0.4.
      expect(e.hi[c]).toBeLessThanOrEqual(line.hi[c] + 0.4 + 1e-9)
      expect(e.hi[c]).toBeGreaterThan(line.hi[c] + 0.4 - 0.006)
      expect(e.lo[c]).toBeGreaterThanOrEqual(line.lo[c] - 0.4 - 1e-9)
      expect(e.lo[c]).toBeLessThan(line.lo[c] - 0.4 + 0.006)
    }
  })

  it('AM radio follows its analytic envelope 1 + 0.8·cos(2π·440·t)', () => {
    const cols = 200
    const T = 2 / 440
    // Sidebands in cosine phase with the carrier's sine: a·sin(ωt)·(1 + 0.8·cos(Ωt)).
    const e = columnExtents(am, 0, 0, T, cols)
    for (let c = 0; c < cols; c++) {
      let top = 0
      for (let i = 0; i <= 20; i++) top = Math.max(top, 1 + 0.8 * Math.cos(2 * Math.PI * 440 * ((c + i / 20) * T) / cols))
      expect(e.hi[c]).toBeLessThanOrEqual(top + 1e-6)
      expect(e.hi[c]).toBeGreaterThan(top - 0.02)
      expect(e.lo[c]).toBeCloseTo(-e.hi[c], 1)
    }
  })

  it('one fast wave alone fills ± its strength exactly', () => {
    const e = columnExtents([wave(1e9, 0.35)], 0.1, 0, 300e-9, 50)
    expect([...e.hi].every(v => Math.abs(v - 0.45) < 1e-12)).toBe(true)
    expect([...e.lo].every(v => Math.abs(v + 0.25) < 1e-12)).toBe(true)
  })

  it('a slow wave is the curve itself: low and high meet at the sample values', () => {
    const cols = 400
    const T = 30e-9
    const e = columnExtents([wave(100e6, 0.5)], 0, 0, T, cols)
    for (const c of [0, 57, 133, 250, 399]) {
      const a = 0.5 * Math.sin(2 * Math.PI * 100e6 * (c / cols) * T)
      const b = 0.5 * Math.sin(2 * Math.PI * 100e6 * ((c + 1) / cols) * T)
      expect(e.lo[c]).toBeLessThanOrEqual(Math.min(a, b) + 1e-12)
      expect(e.hi[c]).toBeGreaterThanOrEqual(Math.max(a, b) - 1e-12)
      expect(e.hi[c] - e.lo[c]).toBeLessThan(0.03)
    }
    expect(extentsPeak(e)).toBeCloseTo(0.5, 3)
  })

  it('ignores switched-off and zero-strength waves; nothing on gives the DC level', () => {
    const on = columnExtents([wave(100e6, 1)], 0, 0, 30e-9, 100)
    const mixed = columnExtents([wave(100e6, 1), wave(3e8, 1, 0, false), wave(5e8, 0)], 0, 0, 30e-9, 100)
    expect([...mixed.hi]).toEqual([...on.hi])
    const none = columnExtents([wave(100e6, 1, 0, false)], 0.25, 0, 30e-9, 10)
    expect([...none.lo]).toEqual(Array(10).fill(0.25))
    expect([...none.hi]).toEqual(Array(10).fill(0.25))
  })

  it('halving a wave’s strength halves the band (the strength always shows)', () => {
    const full = columnExtents([wave(100e6, 1)], 0, 0, 30e-9, 300)
    const half = columnExtents([wave(100e6, 0.5)], 0, 0, 30e-9, 300)
    expect(extentsPeak(half)).toBeCloseTo(extentsPeak(full) / 2, 6)
  })
})
