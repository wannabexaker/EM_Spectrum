// Iterative radix-2 Cooley-Tukey FFT on Float64Array pairs. Tested now, used by the
// Fourier Lab's analyse direction (phase 2).
import type { AnalysisResult, WindowFn } from '@/types/fourier'
import { wrapPhase } from '@/lib/fourier/synth'

interface FftTables {
  rev: Uint32Array
  cos: Float64Array
  sin: Float64Array
}

const tableCache = new Map<number, FftTables>()

export function isPowerOfTwo(n: number): boolean {
  return Number.isInteger(n) && n >= 1 && (n & (n - 1)) === 0
}

function tables(n: number): FftTables {
  const cached = tableCache.get(n)
  if (cached) return cached
  const bits = Math.round(Math.log2(n))
  const rev = new Uint32Array(n)
  for (let i = 0; i < n; i++) {
    let r = 0
    for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b)
    rev[i] = r
  }
  const half = n >> 1
  const cos = new Float64Array(half)
  const sin = new Float64Array(half)
  for (let k = 0; k < half; k++) {
    cos[k] = Math.cos((2 * Math.PI * k) / n)
    sin[k] = -Math.sin((2 * Math.PI * k) / n)
  }
  const t = { rev, cos, sin }
  tableCache.set(n, t)
  return t
}

/** In-place forward DFT: X_k = Σ x_n e^(-2πikn/N). */
export function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length
  if (im.length !== n || !isPowerOfTwo(n)) throw new Error('fft: length must be a matching power of two')
  if (n === 1) return
  const { rev, cos, sin } = tables(n)
  for (let i = 0; i < n; i++) {
    const j = rev[i]
    if (j > i) {
      let t = re[i]; re[i] = re[j]; re[j] = t
      t = im[i]; im[i] = im[j]; im[j] = t
    }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const halfSize = size >> 1
    const step = n / size
    for (let start = 0; start < n; start += size) {
      for (let k = 0; k < halfSize; k++) {
        const wr = cos[k * step]
        const wi = sin[k * step]
        const a = start + k
        const b = a + halfSize
        const tr = re[b] * wr - im[b] * wi
        const ti = re[b] * wi + im[b] * wr
        re[b] = re[a] - tr
        im[b] = im[a] - ti
        re[a] += tr
        im[a] += ti
      }
    }
  }
}

/** In-place inverse DFT (conjugate, forward, conjugate, scale by 1/N). */
export function ifft(re: Float64Array, im: Float64Array): void {
  const n = re.length
  for (let i = 0; i < n; i++) im[i] = -im[i]
  fft(re, im)
  for (let i = 0; i < n; i++) {
    re[i] /= n
    im[i] = -im[i] / n
  }
}

/** Window coefficients, periodic form (so a bin-centred tone stays in its bin pair). */
export function windowCoefficients(n: number, fn: WindowFn): Float64Array {
  const w = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    w[i] = fn === 'hann' ? 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n) : 1
  }
  return w
}

/** Mean of the window: the factor a windowed tone's peak is scaled by. */
export function coherentGain(fn: WindowFn): number {
  return fn === 'hann' ? 0.5 : 1
}

/**
 * Single-sided amplitude and phase of a real signal sampled at fs. A component
 * a·sin(2πft + φ) with f on a bin comes back as amp a and phase φ, matching the
 * synthesis basis; a constant comes back as bin 0.
 */
export function analyse(samples: Float64Array, fs: number, window: WindowFn = 'rect'): AnalysisResult {
  const n = samples.length
  const w = windowCoefficients(n, window)
  const re = new Float64Array(n)
  const im = new Float64Array(n)
  for (let i = 0; i < n; i++) re[i] = samples[i] * w[i]
  fft(re, im)
  const half = n >> 1
  const cg = coherentGain(window)
  const amp = new Float64Array(half + 1)
  const phase = new Float64Array(half + 1)
  let max = 0
  for (let k = 0; k <= half; k++) {
    const mag = Math.hypot(re[k], im[k])
    amp[k] = (k === 0 || k === half ? mag : 2 * mag) / (n * cg)
    if (amp[k] > max) max = amp[k]
  }
  for (let k = 0; k <= half; k++) {
    // X_k of a·sin(θ+φ) points at φ − π/2, so add π/2 back. Noise-level bins get 0.
    phase[k] = k > 0 && amp[k] > max * 1e-6 ? wrapPhase(Math.atan2(im[k], re[k]) + Math.PI / 2) : 0
  }
  return { binHz: fs / n, amp, phase, n, window }
}
