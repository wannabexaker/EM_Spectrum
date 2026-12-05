// One-click examples. Every frequency is a whole multiple of a base, so each preset
// repeats exactly inside the window the scope picks (and its FFT is clean in phase 2).
import { fitWorkBand } from '@/lib/fourier/axis'
import type { Composition, FourierComponent, FourierPresetId } from '@/types/fourier'

export interface FourierPreset {
  id: FourierPresetId
  title: string
  /** One line for the example tile: what you will see. */
  teaser: string
  /** Plain-language caption under the result (Educational). */
  caption: string
  /** The same in technical terms (Professional). */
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
export const TONE_HZ = 100e6
/** A medium-wave carrier and the two sidebands a 440 Hz tone (concert A) puts beside it. */
export const AM_CARRIER_HZ = 1e6
export const AM_TONE_HZ = 440
export const AM_DEPTH = 0.8

export const FOURIER_PRESETS: FourierPreset[] = [
  {
    id: 'tone',
    title: 'One wave',
    teaser: 'A single FM-radio wave. The simplest signal there is.',
    caption:
      'One wave on its own: a smooth, endless up and down. This one repeats every 10 ns, a hundred million times a second.',
    description: 'One sine at 100 MHz (FM broadcast band), amplitude 1.',
    build: () => withBand([comp(0, TONE_HZ, 1)]),
  },
  {
    id: 'square',
    title: 'Square',
    teaser: '8 radio waves stack into flat steps.',
    caption:
      '8 radio waves added together. Each one is faster and weaker than the one before; together they flatten the tops and sharpen the edges into a square wave.',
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
    teaser: 'Two close stations make a slow pulse.',
    caption:
      'Two waves at almost the same frequency. They drift in and out of step, so the sum swells and fades a million times a second.',
    description: 'Two VHF stations 1 MHz apart (100 and 101 MHz) pulse together a million times a second.',
    build: () => withBand(BEATS_HZ.map((f, i) => comp(i, f, 1))),
  },
  {
    id: 'am',
    title: 'AM radio',
    teaser: 'A fast carrier shaped by a 440 Hz tone.',
    caption:
      'A 1 MHz radio wave whose strength swells and shrinks 440 times a second. That slow outline is the sound an AM radio plays.',
    description:
      'Carrier at 1 MHz with sidebands at ±440 Hz, modulation depth 0.8: sin(ω·t)·(1 + 0.8·cos(Ω·t)). The carrier makes 2273 periods per period of the tone.',
    // a·sin(ωt)·(1 + m·cos(Ωt)) = a·sin(ωt) + (a·m/2)·[sin((ω+Ω)t) + sin((ω−Ω)t)]
    build: () =>
      withBand([
        comp(0, AM_CARRIER_HZ, 1),
        comp(1, AM_CARRIER_HZ - AM_TONE_HZ, AM_DEPTH / 2),
        comp(2, AM_CARRIER_HZ + AM_TONE_HZ, AM_DEPTH / 2),
      ]),
  },
  {
    id: 'white-light',
    title: 'White light',
    teaser: '40 colours at once look like noise.',
    caption:
      '40 colours of light at once, each with its own timing. The field looks like noise; your eye would simply see white. This is a sample: real white light holds countless colours.',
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
  return withBand([comp(0, TONE_HZ, 1)])
}
