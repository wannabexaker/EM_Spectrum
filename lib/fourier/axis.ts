// Axis helpers shared by the strip (linear frequency) and the scope (real time).
import { F_MAX, F_MIN } from '@/lib/zoom/logMapper'
import type { FourierComponent, WorkBand } from '@/types/fourier'

/** 1-2-5 step close to `raw`. */
export function niceStep(raw: number): number {
  if (!(raw > 0) || !Number.isFinite(raw)) return 1
  const exp = Math.floor(Math.log10(raw))
  const base = Math.pow(10, exp)
  const m = raw / base
  const nice = m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10
  return nice * base
}

/** Tick values inside [min, max], about `count` of them, on a 1-2-5 grid. */
export function niceTicks(min: number, max: number, count: number): number[] {
  if (!(max > min)) return [min]
  const step = niceStep((max - min) / Math.max(1, count))
  const first = Math.ceil(min / step - 1e-9) * step
  const ticks: number[] = []
  for (let v = first; v <= max + step * 1e-9 && ticks.length < 50; v += step) {
    ticks.push(Math.abs(v) < step * 1e-9 ? 0 : v)
  }
  return ticks
}

const FREQ_UNITS: Array<[number, string]> = [
  [1e24, 'YHz'], [1e21, 'ZHz'], [1e18, 'EHz'], [1e15, 'PHz'], [1e12, 'THz'],
  [1e9, 'GHz'], [1e6, 'MHz'], [1e3, 'kHz'], [1, 'Hz'], [1e-3, 'mHz'],
  [1e-6, 'µHz'], [1e-9, 'nHz'], [1e-12, 'pHz'], [1e-15, 'fHz'],
]

/** Unit for labelling a whole axis, chosen from its largest value. */
export function frequencyUnit(maxHz: number): { factor: number; unit: string } {
  for (const [factor, unit] of FREQ_UNITS) {
    if (maxHz >= factor) return { factor, unit }
  }
  return { factor: 1e-15, unit: 'fHz' }
}

function trim(n: number, digits: number): string {
  return String(Number(n.toPrecision(digits)))
}

/** "10 MHz", "530.5 THz": up to `digits` significant digits, no trailing zeros. */
export function formatHz(hz: number, digits = 4): string {
  if (hz === 0) return '0 Hz'
  const { factor, unit } = frequencyUnit(Math.abs(hz))
  return `${trim(hz / factor, digits)} ${unit}`
}

const PREFIX: Record<string, number> = {
  '': 1, k: 1e3, m: 1e6, g: 1e9, t: 1e12, p: 1e15, e: 1e18, z: 1e21, y: 1e24,
}

/**
 * Parse what a person types into a frequency field: "100 MHz", "5e14", "530thz", "2.4 G".
 * Case-insensitive, so "m" means mega (nobody types millihertz into an EM lab).
 * Returns null for anything that is not a frequency in range.
 */
export function parseFrequency(text: string): number | null {
  const m = /^\s*([0-9]*\.?[0-9]+(?:e[+-]?[0-9]+)?)\s*([kmgtpezy]?)\s*(?:hz)?\s*$/i.exec(text)
  if (!m) return null
  const hz = parseFloat(m[1]) * PREFIX[m[2].toLowerCase()]
  if (!Number.isFinite(hz) || hz < F_MIN || hz > F_MAX) return null
  return hz
}

/**
 * A linear window that shows every enabled component. Harmonic sets (lowest frequency
 * small next to the spread) start at 0 Hz, so their even spacing reads at a glance;
 * tight clusters (beats, a colour range) get a window around themselves.
 */
export function fitWorkBand(components: FourierComponent[]): WorkBand {
  const fs = components.filter(c => c.enabled).map(c => c.freqHz)
  const all = fs.length > 0 ? fs : components.map(c => c.freqHz)
  if (all.length === 0) return { minHz: 0, maxHz: 2e8 }
  const lo = Math.min(...all)
  const hi = Math.max(...all)
  const spread = hi - lo
  if (spread <= hi * 1e-9) return clampBand({ minHz: 0, maxHz: 2 * hi })
  if (lo < spread) {
    const step = niceStep((hi * 1.15) / 8)
    return clampBand({ minHz: 0, maxHz: Math.ceil((hi * 1.15) / step) * step })
  }
  const pad = spread * 0.5
  const step = niceStep((spread + 2 * pad) / 8)
  return clampBand({
    minHz: Math.floor((lo - pad) / step) * step,
    maxHz: Math.ceil((hi + pad) / step) * step,
  })
}

/** Keep a band inside 0..F_MAX and wide enough for double precision to resolve. */
export function clampBand(band: WorkBand): WorkBand {
  let minHz = Math.max(0, band.minHz)
  let maxHz = Math.min(F_MAX, band.maxHz)
  const minWidth = Math.max(maxHz * 1e-7, F_MIN)
  if (!(maxHz - minHz >= minWidth)) {
    const mid = (minHz + maxHz) / 2
    minHz = Math.max(0, mid - minWidth / 2)
    maxHz = minHz + minWidth
  }
  return { minHz, maxHz }
}

/** Scale the band around its centre (factor < 1 zooms in). */
export function zoomBand(band: WorkBand, factor: number): WorkBand {
  const mid = (band.minHz + band.maxHz) / 2
  const half = ((band.maxHz - band.minHz) / 2) * factor
  return clampBand({ minHz: mid - half, maxHz: mid + half })
}
