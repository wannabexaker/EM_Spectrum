// Min and max of the signal inside every pixel column, like an audio waveform overview.
//
// While every wave is slow for the picture this is simply the curve. When a wave completes
// several periods inside one pixel it cannot be drawn as a line; what the eye would see is
// the band between the lowest and the highest value in that pixel. So the scope can draw any
// composition, however far apart its frequencies are: the slow waves show as the band's
// path, the fast ones as its thickness.
//
// How a column is searched. The signal is sampled across the column SAMPLES_PER_PERIOD times
// per period of the fastest wave, so even several unrelated waves with tens of periods per
// pixel are followed closely. The phases advance by rotation, so a sample costs a few
// multiplications per wave instead of a sin and a cos. Between samples the signal cannot rise
// more than ½·M2·(h/2)² above the nearer sample (M2 = Σ a·ω², h the spacing), so only the
// sample peaks within that margin of the best one can hide a higher crest; the most promising
// of those (up to MAX_POLISH, as the budget allows) are polished with Newton steps. A wave too
// fast even for that (under 2 samples per period: hundreds of periods per pixel, fewer under a
// tight budget) is not sampled finely: its envelope says where the extremes are likely, and
// Newton steps climb its nearest crest.
//
// Every number returned is a true value of the signal at a time inside its column, so the
// band never overshoots the truth. How far it falls short is measured in envelope.test.ts
// against brute force refined to the exact extreme: at most 1 % of Σ amp for the presets and
// for two unrelated fast waves, at most 0.5 % for 3 to 8 unrelated waves at 10 to 50 periods
// per column, and at most 1 % for those across a desktop-wide 900 columns under the default
// budget. The work per call is capped (options.budget), so a link with many waves decades
// apart keeps every frame quick; under that cap fewer samples are taken and the band can
// fall shorter, but it still never overshoots.
import type { FourierComponent } from '@/types/fourier'

export interface ColumnExtents {
  /** Lowest value of the signal inside each column. */
  lo: Float64Array
  /** Highest value of the signal inside each column. */
  hi: Float64Array
}

export interface ExtentsOptions {
  /**
   * Most work for the whole call, in wave-samples: one wave at one sample point costs 1, a
   * Newton step for one wave NEWTON_COST. Columns that need less leave the rest to the
   * columns after them.
   */
  budget?: number
}

const TWO_PI = 2 * Math.PI
/** Samples per period of the fastest wave. */
const SAMPLES_PER_PERIOD = 8
/** Most samples per column, whatever the budget. */
const MAX_SAMPLES = 1024
/** Default work for one call: roughly 10 ms on a laptop, whatever the composition. */
export const DEFAULT_BUDGET = 4_000_000
/** A Newton step for one wave (frac, sin, cos) costs about this many rotation steps (measured). */
const NEWTON_COST = 16
/** Newton steps per polish. */
const REFINE_STEPS = 4
/** Polishes per column (one per direction) the sample count leaves budget for. */
const POLISH_RESERVE = 2
/** Most sample peaks polished per column and direction. */
const MAX_POLISH = 6
/** Peaks of the envelope guide polished when a wave is too fast to sample. */
const GUIDE_POLISH = 3

function frac(x: number): number {
  return x - Math.floor(x)
}

/**
 * `cols` columns of equal width covering [startS, startS + durationS].
 * Disabled and zero-strength components are ignored; `dc` is added to both arrays.
 */
export function columnExtents(
  components: FourierComponent[],
  dc: number,
  startS: number,
  durationS: number,
  cols: number,
  options: ExtentsOptions = {},
): ColumnExtents {
  const lo = new Float64Array(Math.max(0, cols)).fill(dc)
  const hi = new Float64Array(Math.max(0, cols)).fill(dc)
  const active = components.filter(c => c.enabled && c.amp > 0)
  const k = active.length
  if (k === 0 || cols <= 0 || !(durationS > 0)) return { lo, hi }

  const dt = durationS / cols
  const amp = new Float64Array(k)
  const phase = new Float64Array(k)
  /** Periods of each wave inside one column. */
  const q = new Float64Array(k)
  /** Angular speed per column: 2π·q. */
  const w = new Float64Array(k)
  let qMax = 0
  for (let j = 0; j < k; j++) {
    amp[j] = active[j].amp
    phase[j] = active[j].phaseRad
    q[j] = active[j].freqHz * dt
    w[j] = TWO_PI * q[j]
    if (q[j] > qMax) qMax = q[j]
  }

  // One wave with at least a full period in every column reaches ±amp in each of them.
  if (k === 1 && qMax >= 1) {
    lo.fill(dc - amp[0])
    hi.fill(dc + amp[0])
    return { lo, hi }
  }

  let budgetLeft = Math.max(0, options.budget ?? DEFAULT_BUDGET)
  const polishCost = NEWTON_COST * k * (REFINE_STEPS + 1)
  // Samples per column, both edges included: enough for the fastest wave, unless the budget
  // (after the edge and one polish per direction) allows fewer.
  const affordable = Math.floor((budgetLeft / cols - POLISH_RESERVE * polishCost) / k) - 2 * NEWTON_COST
  const n = Math.max(3, Math.min(MAX_SAMPLES, Math.ceil(SAMPLES_PER_PERIOD * qMax) + 1, affordable))
  /** Whether that count left room for one polish per direction. */
  const reserved = n <= affordable
  const h = 1 / (n - 1)
  // A wave with fewer than 2 samples per period is not resolved: the envelope guides instead.
  const fast = new Uint8Array(k)
  let anyFast = false
  /** Σ a·ω² over the resolved waves: how fast their slope can turn between samples. */
  let m2 = 0
  for (let j = 0; j < k; j++) {
    if (q[j] * h > 0.5) { fast[j] = 1; anyFast = true }
    else m2 += amp[j] * w[j] * w[j]
  }
  // How far the resolved part can rise between samples above the nearer one.
  const margin = 0.5 * m2 * (h / 2) * (h / 2)
  const stepCos = new Float64Array(k)
  const stepSin = new Float64Array(k)
  for (let j = 0; j < k; j++) {
    stepCos[j] = Math.cos(w[j] * h)
    stepSin[j] = Math.sin(w[j] * h)
  }

  const base = new Float64Array(k)
  const sn = new Float64Array(k)
  const cs = new Float64Array(k)
  const value = new Float64Array(n)
  // Where the extremes are likely when a wave is too fast to sample: the rest of the signal
  // plus (or minus) the fast waves' envelope |Σ a·e^(iθ)|. Only used to choose where to
  // polish; never drawn.
  const upper = new Float64Array(anyFast ? n : 0)
  const lower = new Float64Array(anyFast ? n : 0)
  const picks = new Int32Array(MAX_POLISH + GUIDE_POLISH)
  const rank = new Float64Array(MAX_POLISH)

  /** signal − dc at time t (an edge), from its own reduced phases. */
  const edge = (t: number): number => {
    let s = 0
    for (let j = 0; j < k; j++) s += amp[j] * Math.sin(TWO_PI * frac(active[j].freqHz * t) + phase[j])
    return s
  }

  /**
   * Climb (sign = 1) or descend (sign = −1) from sample `i` towards the nearest extreme.
   * Every point it passes is a true value; the best, times sign, is returned.
   */
  const refine = (i: number, sign: number, best: number): number => {
    const maxStep = 0.25 / qMax
    let p = i * h
    for (let it = 0; it <= REFINE_STEPS; it++) {
      let v = 0
      let d1 = 0
      let d2 = 0
      for (let j = 0; j < k; j++) {
        // Reduced to one turn first: sin is slow and imprecise for huge arguments.
        const th = TWO_PI * frac(base[j] + q[j] * p) + phase[j]
        const s = amp[j] * Math.sin(th)
        v += s
        d1 += amp[j] * w[j] * Math.cos(th)
        d2 -= w[j] * w[j] * s
      }
      if (sign * v > best) best = sign * v
      if (it === REFINE_STEPS) break
      // Newton where the curvature points the right way, a plain uphill step elsewhere.
      let step = sign * d2 < 0 ? -d1 / d2 : sign * Math.sign(d1) * maxStep
      if (step > maxStep) step = maxStep
      else if (step < -maxStep) step = -maxStep
      p = Math.min(1, Math.max(0, p + step))
    }
    return best
  }

  for (let col = 0; col < cols; col++) {
    const allowance = budgetLeft / (cols - col)
    let spent = n * k + 2 * NEWTON_COST * k
    // Reduce the phase at the column's start to one turn, so a large f·t stays precise.
    for (let j = 0; j < k; j++) {
      base[j] = frac(active[j].freqHz * (startS + col * dt))
      const th = TWO_PI * base[j] + phase[j]
      sn[j] = Math.sin(th)
      cs[j] = Math.cos(th)
    }
    for (let i = 0; i < n; i++) {
      let v = 0
      let re = 0
      let im = 0
      for (let j = 0; j < k; j++) {
        const s = sn[j]
        const c = cs[j]
        v += amp[j] * s
        if (fast[j]) { im += amp[j] * s; re += amp[j] * c }
        sn[j] = s * stepCos[j] + c * stepSin[j]
        cs[j] = c * stepCos[j] - s * stepSin[j]
      }
      value[i] = v
      if (anyFast) {
        const env = Math.sqrt(re * re + im * im)
        upper[i] = v - im + env
        lower[i] = v - im - env
      }
    }
    // The last sample is the next column's first: computed the same way as that one, so
    // neighbouring columns meet exactly and rotation rounding never piles up.
    value[n - 1] = edge(startS + (col + 1) * dt)

    for (let dir = 0; dir < 2; dir++) {
      const sign = dir === 0 ? 1 : -1
      let best = -Infinity
      for (let i = 0; i < n; i++) if (sign * value[i] > best) best = sign * value[i]
      // The sample peaks that could hide a crest above the best sample, ranked by the top
      // of the parabola through each peak and its neighbours (the likely crest height).
      // With an unresolved wave the margin does not hold, so the highest peaks are taken.
      let count = 0
      if (qMax > 0.04) {
        for (let i = 0; i < n; i++) {
          const v = sign * value[i]
          if (!anyFast && v + margin <= best) continue
          const a = i > 0 ? sign * value[i - 1] : -Infinity
          const b = i < n - 1 ? sign * value[i + 1] : -Infinity
          if (a > v || b > v) continue
          let crest = v
          if (i > 0 && i < n - 1) {
            const bend = 2 * v - a - b
            if (bend > 0) crest = v + ((a - b) * (a - b)) / (8 * bend)
          } else if (!anyFast) {
            // A peak at the column's edge: the edge value is exact, and a crest just inside
            // shows as the parabola through the edge and the next two samples turning there.
            const y1 = i === 0 ? b : a
            const y2 = sign * value[i === 0 ? 2 : n - 3]
            const c2 = (v - 2 * y1 + y2) / 2
            const b1 = y1 - v - c2
            const x = c2 < 0 ? -b1 / (2 * c2) : 0
            if (!(x > 0 && x < 1)) continue
            crest = v + b1 * x + c2 * x * x
          }
          if (count === MAX_POLISH) {
            if (rank[count - 1] >= crest) continue
            count--
          }
          let p = count++
          while (p > 0 && rank[p - 1] < crest) { picks[p] = picks[p - 1]; rank[p] = rank[p - 1]; p-- }
          picks[p] = i
          rank[p] = crest
        }
        if (anyFast) {
          // And the best few by the envelope guide.
          const guide = sign === 1 ? upper : lower
          for (let g = 0; g < GUIDE_POLISH; g++) {
            let pick = -1
            for (let i = 0; i < n; i++) {
              if (pick >= 0 && sign * guide[i] <= sign * guide[pick]) continue
              let taken = false
              for (let t = 0; t < count; t++) if (picks[t] === i) { taken = true; break }
              if (!taken) pick = i
            }
            if (pick < 0) break
            picks[count++] = pick
          }
        }
      }
      // Highest first. One polish per direction is paid for when the sample count left room
      // for it; more as far as the budget allows, the first direction taking at most half of
      // what is spare so the second one is not starved.
      const limit = dir === 0 ? spent + polishCost + Math.max(0, allowance - spent - 2 * polishCost) / 2 : allowance
      for (let t = 0; t < count; t++) {
        if (spent + polishCost > limit && !(t === 0 && reserved)) break
        best = refine(picks[t], sign, best)
        spent += polishCost
      }
      if (sign === 1) hi[col] = dc + best
      else lo[col] = dc - best
    }
    budgetLeft = Math.max(0, budgetLeft - spent)
  }
  return { lo, hi }
}

/** Largest |value| in a set of extents: the peak the picture has to fit. */
export function extentsPeak(e: ColumnExtents): number {
  let peak = 0
  for (let i = 0; i < e.lo.length; i++) {
    const a = Math.abs(e.lo[i])
    const b = Math.abs(e.hi[i])
    if (a > peak) peak = a
    if (b > peak) peak = b
  }
  return peak
}
