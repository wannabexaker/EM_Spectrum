// Fourier Lab: a composition of sine components placed on the real EM spectrum.

export interface FourierComponent {
  /** Stable short id (c1, c2...). */
  id: string
  /** Real frequency in Hz, F_MIN..F_MAX. */
  freqHz: number
  /** Relative amplitude, 0..1 (arbitrary field units). */
  amp: number
  /** Phase in radians, -π..π. Sine basis: a·sin(2πft + φ). */
  phaseRad: number
  enabled: boolean
}

/** The linear frequency window drawn under the 40-decade overview. */
export interface WorkBand {
  minHz: number
  maxHz: number
}

export interface Composition {
  components: FourierComponent[]
  /** Constant offset added to the sum (Professional only). */
  dc: number
  workBand: WorkBand
}

/** The time window the scope draws, and how it is sampled. */
export interface SampleGrid {
  /** Window length T in real seconds. */
  durationS: number
  /** Sample count, a power of two. */
  n: number
  /** Sample rate n / T in Hz. */
  fs: number
}

export type WindowFn = 'rect' | 'hann'

/** Single-sided spectrum of a real signal. */
export interface AnalysisResult {
  /** Bin spacing fs / N = 1 / T, in Hz. */
  binHz: number
  /** Amplitude per bin, 0..N/2, in the units of the input. */
  amp: Float64Array
  /** Phase per bin in radians, in the sine basis of the synthesis. */
  phase: Float64Array
  n: number
  window: WindowFn
}

export type FourierPresetId = 'tone' | 'square' | 'beats' | 'am' | 'white-light'
