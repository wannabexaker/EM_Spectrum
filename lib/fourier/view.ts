// A zoomable, pannable interval on a linear axis: the strip's work band (Hz) and the
// scope's time window (s). Zooming keeps the point under the cursor where it is, the same
// behaviour as the spectrum map (hooks/useZoom.ts), on a linear axis instead of a log one.
import type { FourierComponent, WorkBand } from '@/types/fourier'
import type { WindowPlan } from '@/lib/fourier/timeScale'
import { clampBand, niceStep } from '@/lib/fourier/axis'
import { F_MIN } from '@/lib/zoom/logMapper'

export interface Interval {
  min: number
  max: number
}

export interface IntervalLimits {
  /** The interval may not leave [lo, hi]. */
  lo: number
  hi: number
  /** Smallest and largest width allowed. */
  minSpan: number
  maxSpan: number
}

export function clampInterval(v: Interval, lim: IntervalLimits): Interval {
  const maxSpan = Math.min(lim.maxSpan, lim.hi - lim.lo)
  const span = Math.min(Math.max(v.max - v.min, Math.min(lim.minSpan, maxSpan)), maxSpan)
  // Keep the centre where it was asked for, then push the interval back inside the limits.
  let min = (v.min + v.max) / 2 - span / 2
  if (min < lim.lo) min = lim.lo
  if (min + span > lim.hi) min = lim.hi - span
  return { min, max: min + span }
}

/** Scale the interval around `anchor` (factor > 1 zooms in), like a wheel step on the map. */
export function zoomIntervalAt(v: Interval, factor: number, anchor: number, lim: IntervalLimits): Interval {
  const maxSpan = Math.min(lim.maxSpan, lim.hi - lim.lo)
  const span = Math.min(Math.max((v.max - v.min) / factor, Math.min(lim.minSpan, maxSpan)), maxSpan)
  const ratio = (anchor - v.min) / (v.max - v.min)
  const min = anchor - ratio * span
  return clampInterval({ min, max: min + span }, lim)
}

export function panInterval(v: Interval, delta: number, lim: IntervalLimits): Interval {
  return clampInterval({ min: v.min + delta, max: v.max + delta }, lim)
}

// ── The strip's work band ────────────────────────────────────

export const bandToInterval = (b: WorkBand): Interval => ({ min: b.minHz, max: b.maxHz })

/** Any interval as a legal work band (inside 0..F_MAX, wide enough to resolve). */
export function intervalToBand(v: Interval): WorkBand {
  return clampBand({ minHz: v.min, maxHz: v.max })
}

/**
 * Where "Add wave" puts a new wave: the middle of the widest empty stretch of the band,
 * on the strip's snap grid. Never on top of an existing wave: two waves at one frequency
 * are one sine, and the second one's strength would only rescale the picture.
 */
export function freeFrequency(components: FourierComponent[], band: WorkBand): number {
  const span = band.maxHz - band.minHz
  const step = niceStep(span / 400)
  const inside = components.map(c => c.freqHz).filter(f => f > band.minHz && f < band.maxHz).sort((a, b) => a - b)
  const marks = [band.minHz, ...inside, band.maxHz]
  let best = (band.minHz + band.maxHz) / 2
  let widest = -1
  // Later gaps win ties, so the first added wave lands above the existing one.
  for (let i = 1; i < marks.length; i++) {
    const gap = marks[i] - marks[i - 1]
    if (gap >= widest) { widest = gap; best = (marks[i] + marks[i - 1]) / 2 }
  }
  const snapped = Math.max(step, F_MIN, Math.round(best / step) * step)
  return components.some(c => Math.abs(c.freqHz - snapped) <= snapped * 1e-9) ? best : snapped
}

// ── The scope's time window ──────────────────────────────────

/** The whole pattern, and how far in one may zoom (two periods of the fastest wave). */
export function timeLimits(plan: WindowPlan): IntervalLimits {
  const full = plan.grid.durationS
  return { lo: 0, hi: full, minSpan: Math.min(full, 2 / plan.fHigh), maxSpan: full }
}

/** The stored view if there is one and it still fits the composition, else the whole pattern. */
export function resolveTimeView(stored: Interval | null, plan: WindowPlan): Interval {
  const lim = timeLimits(plan)
  if (!stored) return { min: 0, max: lim.hi }
  return clampInterval(stored, lim)
}

/**
 * Vertical half-range of the scope in field units. It only moves in 1-2-5 steps and never
 * drops below 1 (one wave at full strength), so a wave's strength shows as its height on
 * screen. Scaling the curve to its own peak would hide it: a lone wave at 30 % would look
 * exactly like one at 100 %.
 */
export function scopeRange(peak: number): number {
  if (!(peak > 1)) return 1
  const exp = Math.floor(Math.log10(peak))
  const base = Math.pow(10, exp)
  const m = peak / base
  return (m <= 1 + 1e-9 ? 1 : m <= 2 + 1e-9 ? 2 : m <= 5 + 1e-9 ? 5 : 10) * base
}
