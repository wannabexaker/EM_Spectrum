import { describe, it, expect } from 'vitest'
import { componentWave, synthesize, wrapPhase } from './synth'
import { analyse } from './fft'
import { FOURIER_PRESETS } from './presets'
import { activeFrequencies, planWindow } from './timeScale'
import type { FourierComponent } from '@/types/fourier'

const k = (freqHz: number, amp: number, phaseRad = 0, enabled = true): FourierComponent =>
  ({ id: 'x', freqHz, amp, phaseRad, enabled })

describe('synth', () => {
  it('gives known sample values', () => {
    const grid = { durationS: 1, n: 8, fs: 8 }
    const w = componentWave(k(1, 2), grid)
    const expected = [0, Math.SQRT2, 2, Math.SQRT2, 0, -Math.SQRT2, -2, -Math.SQRT2]
    expected.forEach((v, i) => expect(w[i]).toBeCloseTo(v, 12))
    // Phase π/2 turns the sine into a cosine.
    expect(componentWave(k(1, 1, Math.PI / 2), grid)[0]).toBeCloseTo(1, 12)
  })

  it('stays exact at real EM frequencies (green light over femtoseconds)', () => {
    const f = 5.6e14
    const grid = { durationS: 3 / f, n: 1024, fs: 1024 * f / 3 }
    const w = componentWave(k(f, 1, 0.3), grid)
    for (const i of [0, 77, 500, 1023]) {
      const t = (i * grid.durationS) / grid.n
      expect(w[i]).toBeCloseTo(Math.sin(2 * Math.PI * f * t + 0.3), 9)
    }
  })

  it('total = dc + sum of the enabled components', () => {
    const grid = { durationS: 1e-6, n: 1024, fs: 1024e6 }
    const parts = [k(3e6, 0.5, 1), k(7e6, 0.2, -2), k(11e6, 0.9, 0, false)]
    const total = synthesize(parts, 0.1, grid)
    const a = componentWave(parts[0], grid)
    const b = componentWave(parts[1], grid)
    for (let i = 0; i < grid.n; i++) expect(total[i]).toBeCloseTo(0.1 + a[i] + b[i], 12)
    expect(componentWave(parts[2], grid).every(v => v === 0)).toBe(true)
  })

  it('wraps phases to (-π, π]', () => {
    expect(wrapPhase(3 * Math.PI)).toBeCloseTo(Math.PI, 12)
    expect(wrapPhase(-Math.PI)).toBeCloseTo(Math.PI, 12)
    expect(wrapPhase(0.5 + 4 * Math.PI)).toBeCloseTo(0.5, 12)
  })

  // AM radio is left out: its window holds more carrier periods than one sampled grid can
  // carry, so the scope draws it from lib/fourier/envelope.ts instead of from samples.
  it('each sampled preset synthesised in its own window is recovered by the FFT', () => {
    for (const preset of FOURIER_PRESETS.filter(p => p.id !== 'am')) {
      const comp = preset.build()
      const plan = planWindow(activeFrequencies(comp.components))!
      expect(plan.tooWide).toBe(false)
      const r = analyse(synthesize(comp.components, comp.dc, plan.grid), plan.grid.fs)
      for (const c of comp.components) {
        const bin = c.freqHz / r.binHz
        expect(Math.abs(bin - Math.round(bin))).toBeLessThan(1e-6)
        expect(r.amp[Math.round(bin)]).toBeCloseTo(c.amp, 6)
      }
    }
  })
})
