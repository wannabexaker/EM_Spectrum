// Where a frequency sits on the real spectrum: its band and the colour the map uses.
import spectrumData from '@/data/spectrum.json'
import { BAND_COLORS, wavelengthToPixiColor } from '@/lib/pixi/colorMapper'
import type { SpectrumBand, SpectrumCategory } from '@/types/spectrum'

export const EM_BANDS = (spectrumData as SpectrumBand[])
  .filter(b => !b.is_sound_overlay)
  .sort((a, b) => a.frequency_min - b.frequency_min)

/** Where bands overlap (near IR / red, violet / UVA) the higher-starting band wins. */
export function bandAt(freqHz: number): SpectrumBand | null {
  let hit: SpectrumBand | null = null
  for (const b of EM_BANDS) if (freqHz >= b.frequency_min && freqHz < b.frequency_max) hit = b
  return hit
}

function hex(color: number): string {
  return `#${color.toString(16).padStart(6, '0')}`
}

/** Real colour for visible light (from its wavelength), the map's band colour otherwise. */
export function colourFor(freqHz: number, category?: SpectrumCategory): string {
  const nm = 299792458 / freqHz * 1e9
  if (nm >= 380 && nm <= 750) return hex(wavelengthToPixiColor(nm))
  const cat = category ?? bandAt(freqHz)?.category
  return cat ? hex(BAND_COLORS[cat]) : '#8888aa'
}

export type DetectionRegime = 'electronic' | 'optical' | 'photon' | 'below-radio'

/**
 * What an instrument at this frequency actually measures. Radio up to the far infrared
 * is followed by electronics; infrared and visible light only as power per colour; from
 * the ultraviolet up light is detected as single photons.
 */
export function detectionRegime(freqHz: number): DetectionRegime {
  if (freqHz < 3) return 'below-radio'
  if (freqHz < 3e12) return 'electronic'
  // 790 THz (380 nm) is the violet edge of the visible range.
  if (freqHz <= 7.9e14) return 'optical'
  return 'photon'
}

export const REGIME_NOTE: Record<DetectionRegime, string> = {
  'below-radio':
    'Below the radio bands the field changes so slowly that it behaves almost like a static field.',
  electronic:
    'Electronics can follow a field this slow: a receiver really measures this waveform.',
  optical:
    'No detector follows a field this fast. Eyes and cameras measure power per colour, not this waveform.',
  photon:
    'At these energies light arrives as single photons. The waveform is the classical model, not something an instrument shows.',
}
