// Fourier Lab URL state, same style as lib/deeplink/urlState.ts.
//   /fourier/?c=1e8:1:0,3e8:0.333:0&dc=0.1&w=0:4e8&mode=pro
//   c    = freq:amp:phase[:0 when switched off], comma-separated, at most MAX_COMPONENTS
//   dc   = constant offset (optional)
//   w    = work band minHz:maxHz (optional; fitted to the components when absent)
//   mode = pro (optional)
// Decoding validates and clamps every field and drops bad entries. Garbage gives null
// (the caller keeps its default); it never throws.
import { clampBand, fitWorkBand } from '@/lib/fourier/axis'
import { wrapPhase } from '@/lib/fourier/synth'
import { F_MAX, F_MIN } from '@/lib/zoom/logMapper'
import type { Composition, FourierComponent, WorkBand } from '@/types/fourier'

export const MAX_COMPONENTS = 64

export interface FourierUrlState {
  composition: Composition
  pro: boolean
}

/** Shortest exact-enough form without '+' (which a query string turns into a space). */
function num(x: number, digits: number): string {
  if (x === 0) return '0'
  const fixed = String(Number(x.toPrecision(digits)))
  const exp = Number(x.toPrecision(digits)).toExponential().replace('e+', 'e')
  return exp.length < fixed.length ? exp : fixed
}

export function encodeFourierState(composition: Composition, pro: boolean): string {
  const params = new URLSearchParams()
  const c = composition.components.slice(0, MAX_COMPONENTS).map(k => {
    const parts = [num(k.freqHz, 7), num(k.amp, 3), num(k.phaseRad, 4)]
    if (!k.enabled) parts.push('0')
    return parts.join(':')
  })
  params.set('c', c.join(','))
  if (composition.dc !== 0) params.set('dc', num(composition.dc, 3))
  params.set('w', `${num(composition.workBand.minHz, 7)}:${num(composition.workBand.maxHz, 7)}`)
  if (pro) params.set('mode', 'pro')
  // URLSearchParams escapes ':' and ','; both are legal in a query, and readable links
  // are easier to share.
  return params.toString().replace(/%3A/gi, ':').replace(/%2C/gi, ',')
}

function finite(s: string | undefined): number | null {
  if (s === undefined || s.trim() === '') return null
  const x = Number(s)
  return Number.isFinite(x) ? x : null
}

function decodeComponent(entry: string, index: number): FourierComponent | null {
  const [f, a, p, on] = entry.split(':')
  const freq = finite(f)
  if (freq === null || freq <= 0) return null
  const amp = finite(a) ?? 1
  const phase = finite(p) ?? 0
  return {
    id: `c${index + 1}`,
    freqHz: Math.min(Math.max(freq, F_MIN), F_MAX),
    amp: Math.min(Math.max(amp, 0), 1),
    phaseRad: wrapPhase(phase),
    enabled: on !== '0',
  }
}

export function decodeFourierState(search: string): FourierUrlState | null {
  try {
    const params = new URLSearchParams(search)
    const c = params.get('c')
    if (!c) return null
    const components: FourierComponent[] = []
    for (const entry of c.split(',')) {
      if (components.length >= MAX_COMPONENTS) break
      const k = decodeComponent(entry, components.length)
      if (k) components.push(k)
    }
    if (components.length === 0) return null

    const dcRaw = finite(params.get('dc') ?? undefined)
    const dc = dcRaw === null ? 0 : Math.min(Math.max(dcRaw, -1), 1)

    let workBand: WorkBand = fitWorkBand(components)
    const w = params.get('w')?.split(':')
    if (w && w.length === 2) {
      const lo = finite(w[0])
      const hi = finite(w[1])
      if (lo !== null && hi !== null && hi > lo && hi > 0) workBand = clampBand({ minHz: lo, maxHz: hi })
    }
    return { composition: { components, dc, workBand }, pro: params.get('mode') === 'pro' }
  } catch {
    return null
  }
}
