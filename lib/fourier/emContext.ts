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

// ── Names and colours for the lab's wave list ────────────────

/** Everyday name of a frequency, for Educational mode. Upper bounds in Hz, ascending. */
const PLAIN_NAMES: Array<[number, string]> = [
  [3, 'Below radio'],
  [3e3, 'Very low radio'],
  [3e5, 'Long-wave radio'],
  [3e6, 'AM radio'],
  [3e7, 'Shortwave radio'],
  [8.8e7, 'VHF radio'],
  [1.08e8, 'FM radio'],
  [3e8, 'VHF radio'],
  [3e9, 'UHF: TV, phones, Wi-Fi'],
  [3e11, 'Microwave'],
  [3e12, 'Terahertz'],
  [4e14, 'Infrared'],
  [4.8e14, 'Red light'],
  [5.08e14, 'Orange light'],
  [5.31e14, 'Yellow light'],
  [5.77e14, 'Green light'],
  [6.06e14, 'Cyan light'],
  [6.68e14, 'Blue light'],
  [7.89e14, 'Violet light'],
  [3e16, 'Ultraviolet'],
  [3e19, 'X-ray'],
  [Infinity, 'Gamma ray'],
]

/** Band designation as engineers write it, for Professional mode. */
const SHORT_NAMES: Array<[number, string]> = [
  [3, 'sub-ELF'], [30, 'ELF'], [300, 'SLF'], [3e3, 'ULF'], [3e4, 'VLF'], [3e5, 'LF'], [3e6, 'MF'],
  [3e7, 'HF'], [3e8, 'VHF'], [3e9, 'UHF'], [3e10, 'SHF'], [3e11, 'EHF'], [3e12, 'THz'],
  [3e13, 'Far IR'], [1.2e14, 'Mid IR'], [4e14, 'Near IR'], [7.89e14, 'Visible'],
  [9.52e14, 'UVA'], [1.07e15, 'UVB'], [3e16, 'UVC / EUV'], [3e19, 'X-ray'], [Infinity, 'Gamma'],
]

const lookup = (table: Array<[number, string]>, freqHz: number): string =>
  (table.find(row => freqHz < row[0]) ?? table[table.length - 1])[1]

export const plainName = (freqHz: number): string => lookup(PLAIN_NAMES, freqHz)
export const shortBandName = (freqHz: number): string => lookup(SHORT_NAMES, freqHz)

/** Visible light, by the same limits colourFor() uses. */
export function isVisible(freqHz: number): boolean {
  const nm = 299792458 / freqHz * 1e9
  return nm >= 380 && nm <= 750
}

/**
 * One colour per wave, used for its dot on the strip, its line in the scope and its row in
 * the list. The palette is the landing page's spectrum bar. Waves outside the visible range
 * all share one band colour on the map, which would make eight radio waves eight identical
 * dots here.
 */
export const WAVE_PALETTE = ['#00d4ff', '#c77dff', '#00ff88', '#ffd60a', '#ff6b35', '#ff5c9d', '#4cc9f0', '#8f84ff']

/** Visible light keeps its true colour; every other wave takes the next palette colour. */
export function waveColours(freqs: number[]): string[] {
  let next = 0
  return freqs.map(f => (isVisible(f) ? colourFor(f) : WAVE_PALETTE[next++ % WAVE_PALETTE.length]))
}

/** Black or white text, whichever reads on the colour (deep reds and violets need white). */
export function inkOn(hexColour: string): string {
  const r = parseInt(hexColour.slice(1, 3), 16)
  const g = parseInt(hexColour.slice(3, 5), 16)
  const b = parseInt(hexColour.slice(5, 7), 16)
  return 0.299 * r + 0.587 * g + 0.114 * b > 120 ? '#02030a' : '#ffffff'
}

/** #rrggbb with an alpha, for canvas fills. */
export function withAlpha(hexColour: string, alpha: number): string {
  const n = parseInt(hexColour.slice(1), 16)
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${alpha})`
}

/** The seven regions of the lab's whole-spectrum bar, low to high. */
export const SPECTRUM_REGIONS: Array<{ id: SpectrumCategory; label: string; short: string; minHz: number; maxHz: number }> = [
  { id: 'radio', label: 'Radio', short: 'Radio', minHz: 3, maxHz: 3e9 },
  { id: 'microwave', label: 'Microwave', short: 'µW', minHz: 3e9, maxHz: 3e12 },
  { id: 'infrared', label: 'Infrared', short: 'IR', minHz: 3e12, maxHz: 4e14 },
  { id: 'visible', label: 'Visible light', short: '', minHz: 4e14, maxHz: 7.89e14 },
  { id: 'ultraviolet', label: 'Ultraviolet', short: 'UV', minHz: 7.89e14, maxHz: 3e16 },
  { id: 'xray', label: 'X-ray', short: 'X', minHz: 3e16, maxHz: 3e19 },
  { id: 'gamma', label: 'Gamma', short: 'γ', minHz: 3e19, maxHz: 1e26 },
]
