import { describe, it, expect } from 'vitest'
import { analyse, coherentGain, fft, ifft, windowCoefficients } from './fft'

const N = 1024

describe('fft', () => {
  it('turns an impulse into a flat spectrum', () => {
    const re = new Float64Array(N)
    const im = new Float64Array(N)
    re[0] = 1
    fft(re, im)
    for (let k = 0; k < N; k++) {
      expect(re[k]).toBeCloseTo(1, 12)
      expect(im[k]).toBeCloseTo(0, 12)
    }
  })

  it('puts a bin-centred sine in one bin with its exact amplitude and phase', () => {
    const fs = 1024
    const samples = new Float64Array(N)
    for (let i = 0; i < N; i++) samples[i] = 0.7 * Math.sin((2 * Math.PI * 50 * i) / fs + 0.6) + 0.25
    const r = analyse(samples, fs)
    expect(r.binHz).toBe(1)
    expect(r.amp[50]).toBeCloseTo(0.7, 10)
    expect(r.phase[50]).toBeCloseTo(0.6, 10)
    expect(r.amp[0]).toBeCloseTo(0.25, 10)
    for (let k = 1; k <= N / 2; k++) if (k !== 50) expect(r.amp[k]).toBeLessThan(1e-10)
  })

  it('satisfies Parseval', () => {
    const re = new Float64Array(N)
    const im = new Float64Array(N)
    let timeEnergy = 0
    for (let i = 0; i < N; i++) {
      re[i] = Math.sin(i * 0.37) + 0.3 * Math.cos(i * 1.9) + ((i * 7919) % 13) / 13
      timeEnergy += re[i] * re[i]
    }
    fft(re, im)
    let freqEnergy = 0
    for (let k = 0; k < N; k++) freqEnergy += re[k] * re[k] + im[k] * im[k]
    expect(freqEnergy / N).toBeCloseTo(timeEnergy, 8)
  })

  it('round-trips through the inverse within 1e-9', () => {
    const re = new Float64Array(N)
    const im = new Float64Array(N)
    const orig = new Float64Array(N)
    for (let i = 0; i < N; i++) orig[i] = re[i] = Math.sin(i) * Math.exp(-i / 300)
    fft(re, im)
    ifft(re, im)
    for (let i = 0; i < N; i++) {
      expect(Math.abs(re[i] - orig[i])).toBeLessThan(1e-9)
      expect(Math.abs(im[i])).toBeLessThan(1e-9)
    }
  })

  it('uses the Hann window coherent gain', () => {
    const w = windowCoefficients(N, 'hann')
    const mean = w.reduce((s, x) => s + x, 0) / N
    expect(mean).toBeCloseTo(coherentGain('hann'), 12)
    const samples = new Float64Array(N)
    for (let i = 0; i < N; i++) samples[i] = Math.sin((2 * Math.PI * 100 * i) / N)
    expect(analyse(samples, N, 'hann').amp[100]).toBeCloseTo(1, 10)
  })

  it('matches a naive O(N²) DFT', () => {
    for (const n of [1, 2, 8, 64, 256]) {
      const x = Array.from({ length: n }, (_, i) => Math.sin(i * 1.3) + ((i * 37) % 11) / 7 - 0.5)
      const y = Array.from({ length: n }, (_, i) => Math.cos(i * 0.7) * 0.3)
      const re = Float64Array.from(x)
      const im = Float64Array.from(y)
      fft(re, im)
      for (let k = 0; k < n; k++) {
        let sr = 0
        let si = 0
        for (let j = 0; j < n; j++) {
          const a = (-2 * Math.PI * k * j) / n
          sr += x[j] * Math.cos(a) - y[j] * Math.sin(a)
          si += x[j] * Math.sin(a) + y[j] * Math.cos(a)
        }
        expect(Math.abs(re[k] - sr)).toBeLessThan(1e-9)
        expect(Math.abs(im[k] - si)).toBeLessThan(1e-9)
      }
    }
  })

  it('rejects lengths that are not a power of two', () => {
    expect(() => fft(new Float64Array(12), new Float64Array(12))).toThrow()
  })
})
