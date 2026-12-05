// Min and max of the signal inside every pixel column, like an audio waveform overview.
//
// While every wave is slow for the picture this is simply the curve. When a wave completes
// several periods inside one pixel it cannot be drawn as a line; what the eye would see is
// the band between the lowest and the highest value in that pixel. So the scope can draw any
// composition, however far apart its frequencies are: the slow waves show as the band's
// path, the fast ones as its thickness.
//
// Every number returned is a true value of the signal at a time inside its column, so the
// band never overshoots the truth. It can fall short of the exact extreme by a little
// (see envelope.test.ts for the measured bounds).
import type { FourierComponent } from '@/types/fourier'

export interface ColumnExtents {
  /** Lowest value of the signal inside each column. */
  lo: Float64Array
  /** Highest value of the signal inside each column. */
  hi: Float64Array
}

const TWO_PI = 2 * Math.PI
const GOLDEN = 0.6180339887498949
/** Samples per period of the fastest wave while the curve is still a line. */
const SAMPLES_PER_PERIOD = 24
/** Sample count per column once a wave has more than one period inside it. */
const BAND_SAMPLES = 32
/** Newton steps towards the nearest crest or trough from the best samples. */
const REFINE_STEPS = 4
/** How many of the best samples are refined, by value and again by envelope. */
const REFINE_CANDIDATES = 3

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
): ColumnExtents {
  const lo = new Float64Array(cols).fill(dc)
  const hi = new Float64Array(cols).fill(dc)
  const active = components.filter(c => c.enabled && c.amp > 0)
  const k = active.length
  if (k === 0 || cols <= 0 || !(durationS > 0)) return { lo, hi }

  const dt = durationS / cols
  const amp = new Float64Array(k)
  const phase = new Float64Array(k)
  /** Periods of each wave inside one column. */
  const q = new Float64Array(k)
  const base = new Float64Array(k)
  let qMax = 0
  for (let j = 0; j < k; j++) {
    amp[j] = active[j].amp
    phase[j] = active[j].phaseRad
    q[j] = active[j].freqHz * dt
    if (q[j] > qMax) qMax = q[j]
  }

  // One wave with at least a full period in every column reaches ±amp in each of them.
  if (k === 1 && qMax >= 1) {
    lo.fill(dc - amp[0])
    hi.fill(dc + amp[0])
    return { lo, hi }
  }

  const line = qMax <= 1
  const m = line ? Math.min(BAND_SAMPLES, Math.max(3, Math.ceil(SAMPLES_PER_PERIOD * qMax) + 2)) : BAND_SAMPLES
  const u = new Float64Array(m)
  const value = new Float64Array(m)
  // Where the extremes are likely to be: the slow part plus (or minus) the envelope of the
  // fast part, |Σ a·e^(iθ)|. Only used to choose where to look; never drawn.
  const upper = new Float64Array(m)
  const lower = new Float64Array(m)
  const fast: number[] = []
  for (let j = 0; j < k; j++) if (q[j] > 1) fast.push(j)

  const at = (pos: number): number => {
    let s = dc
    for (let j = 0; j < k; j++) s += amp[j] * Math.sin(TWO_PI * (base[j] + q[j] * pos) + phase[j])
    return s
  }

  /** Climb (sign = 1) or descend (sign = -1) from `pos` to the nearest extreme inside the column. */
  const refine = (pos: number, sign: 1 | -1, best: number): number => {
    const maxStep = 0.25 / qMax
    let p = pos
    for (let it = 0; it < REFINE_STEPS; it++) {
      let d1 = 0
      let d2 = 0
      for (let j = 0; j < k; j++) {
        const w = TWO_PI * q[j]
        const th = TWO_PI * (base[j] + q[j] * p) + phase[j]
        d1 += amp[j] * w * Math.cos(th)
        d2 -= amp[j] * w * w * Math.sin(th)
      }
      // Newton where the curvature points the right way, a plain uphill step elsewhere.
      let step = sign * d2 < 0 ? -d1 / d2 : sign * Math.sign(d1) * maxStep
      if (step > maxStep) step = maxStep
      else if (step < -maxStep) step = -maxStep
      p = Math.min(1, Math.max(0, p + step))
      const v = at(p)
      if (sign * v > sign * best) best = v
    }
    return best
  }

  for (let c = 0; c < cols; c++) {
    const ta = startS + c * dt
    // Reduce the phase at the column's start to one turn, so a large f·t stays precise.
    for (let j = 0; j < k; j++) base[j] = frac(active[j].freqHz * ta)

    if (line) {
      for (let i = 0; i < m; i++) u[i] = i / (m - 1)
    } else {
      // Both edges (so neighbouring columns meet) and jittered points in between: evenly
      // spaced points could fall in step with a wave and see the same phase every time.
      const shift = frac((c + 1) * 0.7548776662466927)
      u[0] = 0
      u[m - 1] = 1
      for (let i = 1; i < m - 1; i++) u[i] = (i - 1 + frac(shift + i * GOLDEN)) / (m - 2)
    }

    let mn = Infinity
    let mx = -Infinity
    for (let i = 0; i < m; i++) {
      let v = dc
      let re = 0
      let im = 0
      for (let j = 0; j < k; j++) {
        const th = TWO_PI * (base[j] + q[j] * u[i]) + phase[j]
        const s = amp[j] * Math.sin(th)
        v += s
        if (q[j] > 1) { im += s; re += amp[j] * Math.cos(th) }
      }
      value[i] = v
      if (fast.length > 0) {
        const env = Math.sqrt(re * re + im * im)
        upper[i] = v - im + env
        lower[i] = v - im - env
      }
      if (v < mn) mn = v
      if (v > mx) mx = v
    }

    if (line) {
      // A smooth curve: only a crest or trough strictly inside the column can beat the samples.
      if (qMax > 0.04) {
        for (const sign of [1, -1] as const) {
          let pick = 0
          for (let i = 1; i < m; i++) if (sign * value[i] > sign * value[pick]) pick = i
          if (pick === 0 || pick === m - 1) continue
          const r = refine(u[pick], sign, value[pick])
          if (sign === 1) { if (r > mx) mx = r } else if (r < mn) mn = r
        }
      }
    } else {
      // Refine from the best few samples at each end.
      for (const sign of [1, -1] as const) {
        const taken: number[] = []
        const guides = fast.length > 0 ? [value, sign === 1 ? upper : lower] : [value]
        for (const guide of guides) {
          for (let n = 0; n < REFINE_CANDIDATES; n++) {
            let pick = -1
            for (let i = 0; i < m; i++) {
              if (taken.includes(i)) continue
              if (pick < 0 || sign * guide[i] > sign * guide[pick]) pick = i
            }
            if (pick < 0) break
            taken.push(pick)
            const r = refine(u[pick], sign, value[pick])
            if (sign === 1) { if (r > mx) mx = r } else if (r < mn) mn = r
          }
        }
      }
    }
    lo[c] = mn
    hi[c] = mx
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
