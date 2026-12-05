import { describe, it, expect } from 'vitest'
import {
  MAX_N, MAX_SPAN_CYCLES, PLAYBACK_SECONDS, SAMPLES_PER_PERIOD,
  activeFrequencies, formatFactorWords, formatScientific, formatTime, planWindow,
} from './timeScale'
import { fitWorkBand, formatHz, niceTicks, parseFrequency } from './axis'
import { isPowerOfTwo } from './fft'
import type { FourierComponent } from '@/types/fourier'

const cases: number[][] = [
  [100e6],
  [10e6, 30e6, 50e6, 70e6],
  [100e6, 101e6],
  [1e6, 0.99e6, 1.01e6],
  [5.6e14],
  [1, 2, 3],
  [1e20, 1.5e20],
]

describe('planWindow', () => {
  it('covers 3 lowest periods and 2 beat periods, samples the fastest 8 times per period', () => {
    for (const fs of cases) {
      const p = planWindow(fs)!
      const T = p.grid.durationS
      expect(T * p.fLow).toBeGreaterThanOrEqual(3 - 1e-9)
      if (p.beatHz) expect(T * p.beatHz).toBeGreaterThanOrEqual(2 - 1e-9)
      expect(isPowerOfTwo(p.grid.n)).toBe(true)
      expect(p.grid.n).toBeLessThanOrEqual(MAX_N)
      expect(p.grid.n / (p.fHigh * T)).toBeGreaterThanOrEqual(SAMPLES_PER_PERIOD)
      expect(p.grid.fs).toBeCloseTo(p.grid.n / T, 0)
      expect(p.slowMotion).toBeCloseTo(PLAYBACK_SECONDS / T, 6)
      expect(p.tooWide).toBe(false)
    }
  })

  it('finds the beat of close frequencies', () => {
    const p = planWindow([100e6, 101e6])!
    expect(p.beatHz).toBeCloseTo(1e6, 0)
    expect(p.grid.durationS).toBeCloseTo(2e-6, 15)
  })

  it('flags components too far apart instead of faking a window', () => {
    expect(planWindow([100e6, 5.6e14])!.tooWide).toBe(true)
    expect(planWindow([1e6, 1e6 * MAX_SPAN_CYCLES])!.tooWide).toBe(true)
    // Right at the edge: 3 periods of 1 MHz hold 3·600 cycles of 600 MHz < 2048.
    expect(planWindow([1e6, 600e6])!.tooWide).toBe(false)
  })

  it('returns null with nothing to show', () => {
    expect(planWindow([])).toBeNull()
  })

  it('activeFrequencies skips off, silent and duplicate components', () => {
    const c = (freqHz: number, amp = 1, enabled = true): FourierComponent => ({ id: 'x', freqHz, amp, phaseRad: 0, enabled })
    expect(activeFrequencies([c(3e6), c(1e6), c(1e6), c(5e6, 0), c(7e6, 1, false)])).toEqual([1e6, 3e6])
  })
})

describe('formatting', () => {
  it('formats real time', () => {
    expect(formatTime(3e-7)).toBe('300 ns')
    expect(formatTime(2e-13)).toBe('200 fs')
    expect(formatTime(2e-6)).toBe('2 µs')
    expect(formatTime(5)).toBe('5 s')
  })

  it('formats factors', () => {
    expect(formatScientific(1.333e7)).toBe('1.3 × 10⁷')
    expect(formatScientific(1e15)).toBe('10¹⁵')
    expect(formatScientific(12)).toBe('12')
    expect(formatFactorWords(1.33e7)).toBe('about ten million')
    expect(formatFactorWords(2e14)).toBe('about a hundred trillion')
    expect(formatFactorWords(1e3)).toBe('about a thousand')
    expect(formatFactorWords(80)).toBe('about a hundred')
  })

  it('formats and parses frequencies', () => {
    expect(formatHz(10e6)).toBe('10 MHz')
    expect(formatHz(5.305e14)).toBe('530.5 THz')
    expect(parseFrequency('100 MHz')).toBe(100e6)
    expect(parseFrequency('5e14')).toBe(5e14)
    expect(parseFrequency('530thz')).toBeCloseTo(530e12, 0)
    expect(parseFrequency('2.4 G')).toBeCloseTo(2.4e9, 0)
    expect(parseFrequency('fast')).toBeNull()
    expect(parseFrequency('1e40')).toBeNull()
  })

  it('makes nice ticks and fits the work band', () => {
    expect(niceTicks(0, 80e6, 4)).toEqual([0, 20e6, 40e6, 60e6, 80e6])
    const c = (freqHz: number): FourierComponent => ({ id: 'x', freqHz, amp: 1, phaseRad: 0, enabled: true })
    const harmonic = fitWorkBand([c(10e6), c(30e6), c(70e6)])
    expect(harmonic.minHz).toBe(0)
    expect(harmonic.maxHz).toBeGreaterThan(70e6)
    const beats = fitWorkBand([c(100e6), c(101e6)])
    expect(beats.minHz).toBeGreaterThan(98e6)
    expect(beats.minHz).toBeLessThan(100e6)
    expect(beats.maxHz).toBeGreaterThan(101e6)
    expect(beats.maxHz).toBeLessThan(103e6)
  })
})

import { countInWords, timeInWords } from './timeScale'

describe('durations and counts in plain words', () => {
  it('says a duration without unit symbols', () => {
    expect(timeInWords(30e-9)).toBe('30 billionths of a second')
    expect(timeInWords(200e-15)).toBe('200 quadrillionths of a second')
    expect(timeInWords(4.545e-3)).toBe('4.5 thousandths of a second')
    expect(timeInWords(2)).toBe('2 seconds')
    expect(timeInWords(0)).toBe('no time')
  })

  it('says a count of periods the way a sentence needs it', () => {
    expect(countInWords(300)).toBe('300')
    expect(countInWords(4545.4)).toBe('4,545')
    expect(countInWords(28000)).toBe('28 thousand')
    expect(countInWords(1.68e7)).toBe('17 million')
    expect(countInWords(5.6e9)).toBe('5.6 × 10⁹')
  })
})
