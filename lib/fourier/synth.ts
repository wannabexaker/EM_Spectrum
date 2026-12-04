// Direct synthesis: x(t_n) = dc + Σ a_k·sin(2π f_k t_n + φ_k), t_n = n·T/N.
// Computed term by term, not by inverse FFT, so non-harmonic frequencies are exact and
// nothing is forced to repeat inside the window.
import type { FourierComponent, SampleGrid } from '@/types/fourier'

/** Wrap an angle to (-π, π]. */
export function wrapPhase(p: number): number {
  const twoPi = 2 * Math.PI
  let r = ((((p + Math.PI) % twoPi) + twoPi) % twoPi) - Math.PI
  if (r <= -Math.PI) r += twoPi
  return r
}

/** One component's contribution over the grid. */
export function componentWave(c: FourierComponent, grid: SampleGrid): Float64Array {
  const out = new Float64Array(grid.n)
  if (!c.enabled || c.amp === 0) return out
  const dt = grid.durationS / grid.n
  // Phase advance per sample, reduced to one turn first so large f·t stays precise.
  const cyclesPerSample = c.freqHz * dt
  const frac = cyclesPerSample - Math.floor(cyclesPerSample)
  for (let i = 0; i < grid.n; i++) {
    const cycles = (frac * i) % 1
    out[i] = c.amp * Math.sin(2 * Math.PI * cycles + c.phaseRad)
  }
  return out
}

/** The full sum over the grid. */
export function synthesize(components: FourierComponent[], dc: number, grid: SampleGrid): Float64Array {
  const total = new Float64Array(grid.n).fill(dc)
  for (const c of components) {
    if (!c.enabled || c.amp === 0) continue
    const wave = componentWave(c, grid)
    for (let i = 0; i < grid.n; i++) total[i] += wave[i]
  }
  return total
}
