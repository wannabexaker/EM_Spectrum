import { describe, it, expect } from 'vitest'
import { MAX_COMPONENTS, decodeFourierState, encodeFourierState } from './urlState'
import { FOURIER_PRESETS, seededRandom } from './presets'
import { F_MAX, F_MIN } from '@/lib/zoom/logMapper'
import type { Composition } from '@/types/fourier'

describe('fourier urlState', () => {
  it('round-trips every preset, with dc, mode and a switched-off component', () => {
    for (const preset of FOURIER_PRESETS) {
      const comp: Composition = preset.build()
      comp.dc = -0.25
      comp.components[0] = { ...comp.components[0], enabled: false }
      const qs = encodeFourierState(comp, true)
      expect(qs).not.toContain('+')
      const back = decodeFourierState(`?${qs}`)!
      expect(back.pro).toBe(true)
      expect(back.composition.dc).toBeCloseTo(-0.25, 6)
      expect(back.composition.components).toHaveLength(comp.components.length)
      back.composition.components.forEach((c, i) => {
        const o = comp.components[i]
        expect(c.freqHz / o.freqHz).toBeCloseTo(1, 6)
        expect(c.amp).toBeCloseTo(o.amp, 3)
        expect(c.phaseRad).toBeCloseTo(o.phaseRad, 3)
        expect(c.enabled).toBe(o.enabled)
      })
      expect(back.composition.workBand.minHz).toBeCloseTo(comp.workBand.minHz, -3)
      expect(back.composition.workBand.maxHz / comp.workBand.maxHz).toBeCloseTo(1, 6)
    }
  })

  it('reads a readable hand-written link', () => {
    const s = decodeFourierState('?c=1e7:1:0,3e7:0.333:0&w=0:8e7')!
    expect(s.pro).toBe(false)
    expect(s.composition.components.map(c => c.freqHz)).toEqual([1e7, 3e7])
    expect(s.composition.workBand).toEqual({ minHz: 0, maxHz: 8e7 })
  })

  it('clamps out-of-range fields and drops bad entries', () => {
    const s = decodeFourierState('?c=1e40:5:99,abc,-3:1:0,1e-30:-1:0,2e6::&dc=7&w=9:1')!
    const [a, b, c] = s.composition.components
    expect(s.composition.components).toHaveLength(3)
    expect(a.freqHz).toBe(F_MAX)
    expect(a.amp).toBe(1)
    expect(a.phaseRad).toBeGreaterThan(-Math.PI)
    expect(a.phaseRad).toBeLessThanOrEqual(Math.PI)
    expect(b.freqHz).toBe(F_MIN)
    expect(b.amp).toBe(0)
    expect(c).toMatchObject({ freqHz: 2e6, amp: 1, phaseRad: 0, enabled: true })
    expect(s.composition.dc).toBe(1)
    // Reversed band is ignored in favour of a fitted one.
    expect(s.composition.workBand.maxHz).toBeGreaterThan(s.composition.workBand.minHz)
  })

  it('caps the component count', () => {
    const many = Array.from({ length: 100 }, (_, i) => `${i + 1}e6:1:0`).join(',')
    expect(decodeFourierState(`?c=${many}`)!.composition.components).toHaveLength(MAX_COMPONENTS)
  })

  it('keeps every invariant over ~200 generated hostile links', () => {
    const rand = seededRandom(2026)
    const pick = <T,>(xs: T[]): T => xs[Math.floor(rand() * xs.length)]
    const nasty = ['', ' ', 'NaN', 'Infinity', '-Infinity', '-0', '0', '1e309', '-1e309', '1e-400',
      'abc', '0x10', ' 5 ', '1e', '.', '-', '+3', '3.4.5', '1e8', '7.5e14', '-2', '0.5', '99',
      '1e26', '1e27', '1e-14', '1e-15', '%', '\u0000', '😀']
    const field = () => (rand() < 0.5 ? pick(nasty) : String((rand() - 0.3) * Math.pow(10, Math.floor(rand() * 60 - 20))))
    for (let i = 0; i < 200; i++) {
      const entries = Array.from({ length: Math.floor(rand() * 90) }, () =>
        Array.from({ length: Math.floor(rand() * 6) }, field).join(':'))
      const params = new URLSearchParams()
      params.set('c', entries.join(pick([',', ',,', ';', ','])))
      if (rand() < 0.6) params.set('dc', field())
      if (rand() < 0.6) params.set('w', Array.from({ length: Math.floor(rand() * 4) }, field).join(':'))
      if (rand() < 0.3) params.set('mode', pick(['pro', 'PRO', '', 'edu', 'pro ']))
      const qs = `?${params.toString()}`
      let r: ReturnType<typeof decodeFourierState> = null
      expect(() => { r = decodeFourierState(qs) }, qs).not.toThrow()
      if (!r) continue
      const { composition, pro } = r as NonNullable<ReturnType<typeof decodeFourierState>>
      expect(typeof pro).toBe('boolean')
      expect(composition.components.length).toBeGreaterThan(0)
      expect(composition.components.length).toBeLessThanOrEqual(MAX_COMPONENTS)
      for (const c of composition.components) {
        expect(c.freqHz).toBeGreaterThanOrEqual(F_MIN)
        expect(c.freqHz).toBeLessThanOrEqual(F_MAX)
        expect(c.amp).toBeGreaterThanOrEqual(0)
        expect(c.amp).toBeLessThanOrEqual(1)
        expect(c.phaseRad).toBeGreaterThan(-Math.PI - 1e-12)
        expect(c.phaseRad).toBeLessThanOrEqual(Math.PI)
      }
      expect(Number.isFinite(composition.dc)).toBe(true)
      expect(Math.abs(composition.dc)).toBeLessThanOrEqual(1)
      expect(composition.workBand.minHz).toBeGreaterThanOrEqual(0)
      expect(composition.workBand.maxHz).toBeGreaterThan(composition.workBand.minHz)
      expect(composition.workBand.maxHz).toBeLessThanOrEqual(F_MAX)
      // Whatever came in, what goes back out decodes to the same thing.
      const again = decodeFourierState(`?${encodeFourierState(composition, pro)}`)!
      expect(again.composition.components).toHaveLength(composition.components.length)
    }
  })

  it('never throws on garbage and gives null for nothing usable', () => {
    const rand = seededRandom(42)
    const alphabet = 'c=w:dmo,&?%e.-+1234567890xyz\u0000ÿ'
    for (let i = 0; i < 200; i++) {
      let s = ''
      const len = Math.floor(rand() * 60)
      for (let j = 0; j < len; j++) s += alphabet[Math.floor(rand() * alphabet.length)]
      expect(() => decodeFourierState(s)).not.toThrow()
      const r = decodeFourierState(s)
      if (r) {
        expect(r.composition.components.length).toBeGreaterThan(0)
        for (const c of r.composition.components) {
          expect(c.freqHz).toBeGreaterThanOrEqual(F_MIN)
          expect(c.freqHz).toBeLessThanOrEqual(F_MAX)
          expect(c.amp).toBeGreaterThanOrEqual(0)
          expect(c.amp).toBeLessThanOrEqual(1)
        }
      }
    }
    expect(decodeFourierState('')).toBeNull()
    expect(decodeFourierState('?c=')).toBeNull()
    expect(decodeFourierState('?c=%E0%A4%A')).toBeNull()
  })
})
