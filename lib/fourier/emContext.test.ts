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

import { SPECTRUM_REGIONS, WAVE_PALETTE, inkOn, isVisible, plainName, shortBandName, waveColours, withAlpha } from './emContext'

describe('fourier wave names and colours', () => {
  it('names a frequency in plain words and as a band designation', () => {
    expect(plainName(100e6)).toBe('FM radio')
    expect(plainName(10e6)).toBe('Shortwave radio')
    expect(plainName(1e6)).toBe('AM radio')
    expect(plainName(2.4e9)).toBe('UHF: TV, phones, Wi-Fi')
    expect(plainName(5.6e14)).toBe('Green light')
    expect(plainName(1e18)).toBe('X-ray')
    expect(plainName(1e25)).toBe('Gamma ray')
    expect(plainName(1e-3)).toBe('Below radio')
    expect(shortBandName(100e6)).toBe('VHF')
    expect(shortBandName(10e6)).toBe('HF')
    expect(shortBandName(5.6e14)).toBe('Visible')
  })

  it('agrees with the map’s bands on where the visible colours and the radio bands start', () => {
    for (const b of EM_BANDS.filter(x => x.category === 'visible')) {
      const mid = Math.sqrt(b.frequency_min * b.frequency_max)
      expect(plainName(mid).toLowerCase()).toBe(b.label.toLowerCase())
    }
    for (const id of ['radio-hf', 'radio-vhf', 'radio-uhf'] as const) {
      const b = EM_BANDS.find(x => x.id === id)!
      expect(shortBandName(b.frequency_min)).toBe(id.split('-')[1].toUpperCase())
    }
  })

  it('gives every non-visible wave its own palette colour and visible light its real one', () => {
    const colours = waveColours([10e6, 30e6, 5.6e14, 50e6])
    expect(colours[0]).toBe(WAVE_PALETTE[0])
    expect(colours[1]).toBe(WAVE_PALETTE[1])
    expect(colours[2]).toBe(colourFor(5.6e14))
    // The visible wave does not use up a palette slot.
    expect(colours[3]).toBe(WAVE_PALETTE[2])
    expect(new Set(waveColours(Array.from({ length: 8 }, (_, i) => (i + 1) * 1e7))).size).toBe(8)
    expect(isVisible(5.6e14)).toBe(true)
    expect(isVisible(1e8)).toBe(false)
  })

  it('picks readable text for a colour and builds rgba strings', () => {
    expect(inkOn('#00d4ff')).toBe('#02030a')
    expect(inkOn('#ffd60a')).toBe('#02030a')
    expect(inkOn('#5a0000')).toBe('#ffffff')
    expect(inkOn(colourFor(4.0e14))).toBe('#ffffff')
    expect(withAlpha('#00d4ff', 0.5)).toBe('rgba(0,212,255,0.5)')
  })

  it('the spectrum bar regions are contiguous from radio to gamma', () => {
    for (let i = 1; i < SPECTRUM_REGIONS.length; i++) {
      expect(SPECTRUM_REGIONS[i].minHz).toBe(SPECTRUM_REGIONS[i - 1].maxHz)
    }
    expect(SPECTRUM_REGIONS.map(r => r.id)).toEqual(['radio', 'microwave', 'infrared', 'visible', 'ultraviolet', 'xray', 'gamma'])
  })
})
