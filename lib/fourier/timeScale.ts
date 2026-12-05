// Choosing the time window for real EM frequencies, and saying honestly how it is shown.
//
// The scope's axis is always real time (ns for FM radio, fs for light). Only the sweep
// line's playback is slowed down, and the factor is always printed. The curve's shape is
// exact: a sum of sinusoids depends only on frequency ratios and phases.
import type { FourierComponent, SampleGrid } from '@/types/fourier'

export const MIN_N = 1024
export const MAX_N = 16384
/** Samples per period of the fastest component. */
export const SAMPLES_PER_PERIOD = 8
/**
 * Most periods of the fastest component one window may hold: MAX_N / SAMPLES_PER_PERIOD.
 * Beyond it the grid could not sample the fast wave, and on screen it would be a solid
 * block next to a flat line, so the scope refuses instead of drawing something false.
 */
export const MAX_SPAN_CYCLES = MAX_N / SAMPLES_PER_PERIOD
/** On-screen seconds the sweep line takes to cross the whole window. */
export const PLAYBACK_SECONDS = 4

export interface WindowPlan {
  grid: SampleGrid
  fLow: number
  fHigh: number
  /** Slowest beat 1 / min|f_i − f_j|, as a frequency; null with one distinct frequency. */
  beatHz: number | null
  /** Periods of the fastest component inside the window. */
  spanCycles: number
  /** True when the components are too far apart to draw in one honest window. */
  tooWide: boolean
  /** Real time is slowed this many times during playback (< 1 means sped up). */
  slowMotion: number
}

function nextPow2(x: number): number {
  return Math.pow(2, Math.ceil(Math.log2(Math.max(1, x))))
}

/** Frequencies the scope has to show: enabled, audible, distinct. */
export function activeFrequencies(components: FourierComponent[]): number[] {
  const fs = components.filter(c => c.enabled && c.amp > 0).map(c => c.freqHz).sort((a, b) => a - b)
  const out: number[] = []
  for (const f of fs) {
    if (out.length === 0 || f - out[out.length - 1] > f * 1e-12) out.push(f)
  }
  return out
}

/**
 * T covers at least 3 periods of the lowest frequency, and 2 periods of the slowest beat
 * when that is longer (beats, AM). N is the smallest power of two giving
 * SAMPLES_PER_PERIOD samples per fastest period, between MIN_N and MAX_N.
 */
export function planWindow(freqs: number[]): WindowPlan | null {
  if (freqs.length === 0) return null
  const sorted = [...freqs].sort((a, b) => a - b)
  const fLow = sorted[0]
  const fHigh = sorted[sorted.length - 1]
  let minDiff = Infinity
  for (let i = 1; i < sorted.length; i++) {
    const d = sorted[i] - sorted[i - 1]
    if (d > sorted[i] * 1e-12 && d < minDiff) minDiff = d
  }
  const beatHz = Number.isFinite(minDiff) ? minDiff : null
  const durationS = Math.max(3 / fLow, beatHz ? 2 / beatHz : 0)
  const spanCycles = fHigh * durationS
  const tooWide = spanCycles > MAX_SPAN_CYCLES
  const n = Math.min(MAX_N, Math.max(MIN_N, nextPow2(Math.ceil(SAMPLES_PER_PERIOD * spanCycles))))
  return {
    grid: { durationS, n, fs: n / durationS },
    fLow,
    fHigh,
    beatHz,
    spanCycles,
    tooWide,
    slowMotion: PLAYBACK_SECONDS / durationS,
  }
}

const TIME_UNITS: Array<[number, string]> = [
  [1, 's'], [1e-3, 'ms'], [1e-6, 'µs'], [1e-9, 'ns'], [1e-12, 'ps'],
  [1e-15, 'fs'], [1e-18, 'as'], [1e-21, 'zs'], [1e-24, 'ys'],
]

/** Unit for a whole time axis, chosen from its length. */
export function timeUnit(maxS: number): { factor: number; unit: string } {
  if (maxS >= 1) return { factor: 1, unit: 's' }
  for (const [factor, unit] of TIME_UNITS) {
    if (maxS >= factor) return { factor, unit }
  }
  return { factor: 1e-24, unit: 'ys' }
}

/** "30 ns", "200 fs", "3.2e+14 s". */
export function formatTime(seconds: number, digits = 3): string {
  if (seconds === 0) return '0 s'
  if (seconds >= 1e4) return `${seconds.toExponential(1)} s`
  const { factor, unit } = timeUnit(seconds)
  return `${Number((seconds / factor).toPrecision(digits))} ${unit}`
}

const SUPERSCRIPT: Record<string, string> = {
  '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
}

/** "1.3 × 10⁷" (plain digits below 1000). */
export function formatScientific(x: number, digits = 2): string {
  if (x >= 0.001 && x < 1000) return String(Number(x.toPrecision(digits)))
  const exp = Math.floor(Math.log10(x))
  const mant = Number((x / Math.pow(10, exp)).toPrecision(digits))
  const sup = String(exp).split('').map(ch => SUPERSCRIPT[ch]).join('')
  return mant === 1 ? `10${sup}` : `${mant} × 10${sup}`
}

const SCALE_WORDS = ['', 'thousand', 'million', 'billion', 'trillion', 'quadrillion', 'quintillion', 'sextillion', 'septillion']

/** "about ten million": the factor rounded to a power of ten, in words. */
export function formatFactorWords(x: number): string {
  if (!(x > 0) || !Number.isFinite(x)) return 'an unknown number of'
  const exp = Math.round(Math.log10(x))
  if (exp <= 0) return 'about one'
  const group = Math.floor(exp / 3)
  const lead = ['', 'ten ', 'a hundred '][exp % 3]
  const word = SCALE_WORDS[group]
  if (word === undefined) return `about 10^${exp}`
  if (group === 0) return `about ${lead.trim()}`
  return `about ${lead || 'a '}${word}`
}

const TIME_WORDS: Array<[number, string]> = [
  [1, 'seconds'], [1e-3, 'thousandths of a second'], [1e-6, 'millionths of a second'],
  [1e-9, 'billionths of a second'], [1e-12, 'trillionths of a second'],
  [1e-15, 'quadrillionths of a second'], [1e-18, 'quintillionths of a second'],
]

/** "30 billionths of a second": a duration for someone who does not read ns or fs. */
export function timeInWords(seconds: number): string {
  if (!(seconds > 0) || !Number.isFinite(seconds)) return 'no time'
  if (seconds >= 1) return `${Number(seconds.toPrecision(2))} seconds`
  const [factor, words] = TIME_WORDS.find(row => seconds >= row[0]) ?? TIME_WORDS[TIME_WORDS.length - 1]
  return `${Number((seconds / factor).toPrecision(2))} ${words}`
}

/** "300", "4,545", "28 thousand", "1.7 million", "5.6 × 10⁹": a count of wiggles in a sentence. */
export function countInWords(n: number): string {
  if (!(n >= 0) || !Number.isFinite(n)) return 'countless'
  if (n < 1e4) return Math.round(n).toLocaleString('en-US')
  if (n < 1e6) return `${Math.round(n / 1e3)} thousand`
  if (n < 1e9) return `${Number((n / 1e6).toPrecision(2))} million`
  return formatScientific(n)
}
