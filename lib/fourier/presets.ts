// One-click examples. Every frequency is a whole multiple of a base, so each preset
// repeats exactly inside the window the scope picks (and its FFT is clean in phase 2).
import { fitWorkBand } from '@/lib/fourier/axis'
import type { Composition, FourierComponent, FourierPresetId } from '@/types/fourier'

export interface FourierPreset {
  id: FourierPresetId
  title: string
  description: string
  build: () => Composition
}

function comp(i: number, freqHz: number, amp: number, phaseRad = 0): FourierComponent {
  return { id: `c${i + 1}`, freqHz, amp, phaseRad, enabled: true }
}

function withBand(components: FourierComponent[]): Composition {
  return { components, dc: 0, workBand: fitWorkBand(components) }
}

/** Deterministic PRNG (mulberry32), so the white-light sample is the same for everyone. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const SQUARE_FUNDAMENTAL_HZ = 10e6
export const SQUARE_HARMONICS = 8
export const BEATS_HZ: [number, number] = [100e6, 101e6]
export const WHITE_LIGHT_STEP_HZ = 10e12
export const WHITE_LIGHT_SEED = 7

export const FOURIER_PRESETS: FourierPreset[] = [
  {
    id: 'square',
    title: 'Square wave',
    description: 'Odd harmonics of 10 MHz (HF radio) at strengths 1, 1/3, 1/5… add up to a square wave.',
    // The series is (4/π)·Σ sin(nωt)/n; the 4/π is a common scale, left out so the
    // strongest term stays at 1.
    build: () =>
      withBand(
        Array.from({ length: SQUARE_HARMONICS }, (_, i) => {
          const n = 2 * i + 1
          return comp(i, n * SQUARE_FUNDAMENTAL_HZ, 1 / n)
        }),
      ),
  },
  {
    id: 'beats',
    title: 'Beats',
    description: 'Two VHF stations 1 MHz apart (100 and 101 MHz) pulse together a million times a second.',
    build: () => withBand(BEATS_HZ.map((f, i) => comp(i, f, 1))),
  },
  {
    id: 'white-light',
    title: 'White light (sample)',
    description: '40 colours from 400 to 790 THz with random phases: the field looks like noise, the spectrum is flat.',
    build: () => {
      const rand = seededRandom(WHITE_LIGHT_SEED)
      const components = Array.from({ length: 40 }, (_, i) =>
        comp(i, (40 + i) * WHITE_LIGHT_STEP_HZ, 0.5, (rand() * 2 - 1) * Math.PI),
      )
      return withBand(components)
    },
  },
]

export function getPreset(id: string): FourierPreset | undefined {
  return FOURIER_PRESETS.find(p => p.id === id)
}

/** The start screen: one pure wave at 100 MHz, in the FM broadcast band. */
export function defaultComposition(): Composition {
  return withBand([comp(0, 100e6, 1)])
}
