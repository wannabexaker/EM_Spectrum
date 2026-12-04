import { describe, it, expect } from 'vitest'
import { EM_BANDS, bandAt, colourFor, detectionRegime } from './emContext'
import { BAND_COLORS } from '@/lib/pixi/colorMapper'

const rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))

describe('fourier emContext', () => {
  it('excludes the sound overlay and sorts by frequency', () => {
    expect(EM_BANDS.some(b => b.is_sound_overlay)).toBe(false)
    for (let i = 1; i < EM_BANDS.length; i++) {
      expect(EM_BANDS[i].frequency_min).toBeGreaterThanOrEqual(EM_BANDS[i - 1].frequency_min)
    }
  })

  it('finds the band of a frequency', () => {
    expect(bandAt(100e6)?.id).toBe('radio-vhf')
    expect(bandAt(10e6)?.id).toBe('radio-hf')
    expect(bandAt(5.6e14)?.id).toBe('visible-green')
    // Overlaps: the higher-starting band wins.
    expect(bandAt(4.2e14)?.id).toBe('visible-red')
    expect(bandAt(7.6e14)?.id).toBe('uv-uva')
    // Gaps in the data give null, not a wrong band.
    expect(bandAt(1e16)).toBeNull()
    expect(bandAt(1)).toBeNull()
  })

  it('gives real colours for light and band colours elsewhere', () => {
    const [r, g, b] = rgb(colourFor(5.6e14)) // ~535 nm, green
    expect(g).toBeGreaterThan(200)
    expect(g).toBeGreaterThan(b)
    expect(r).toBeLessThan(g)
    const [rr, , rb] = rgb(colourFor(4.4e14)) // ~680 nm, red
    expect(rr).toBeGreaterThan(150)
    expect(rb).toBe(0)
    expect(colourFor(100e6)).toBe(`#${BAND_COLORS.radio.toString(16).padStart(6, '0')}`)
    expect(colourFor(1e16)).toBe('#8888aa')
    expect(colourFor(1e16, 'xray')).toBe(`#${BAND_COLORS.xray.toString(16).padStart(6, '0')}`)
  })

  it('names what an instrument measures at each frequency', () => {
    expect(detectionRegime(1)).toBe('below-radio')
    expect(detectionRegime(100e6)).toBe('electronic')
    expect(detectionRegime(2.99e12)).toBe('electronic')
    expect(detectionRegime(3e12)).toBe('optical')
    expect(detectionRegime(7.9e14)).toBe('optical')
    expect(detectionRegime(7.91e14)).toBe('photon')
    expect(detectionRegime(1e20)).toBe('photon')
  })
})
