import { describe, it, expect } from 'vitest'
import spectrumData from '@/data/spectrum.json'
import { bandMapUrl, bandMapView, readBandParam, withoutBandParam } from './bandLink'
import { MAX_ZOOM, MIN_ZOOM } from '@/lib/zoom/logMapper'
import type { SpectrumBand } from '@/types/spectrum'

const bands = spectrumData as SpectrumBand[]

describe('band page redirect target', () => {
  it('has a band page for every band in the data', () => {
    expect(bands.length).toBeGreaterThan(30)
  })

  // The defect this replaces: "/spectrum/?f=9.487e+7" read back as "9.487e 7", so
  // /radio-vhf/ opened the map at 9.487 Hz instead of 94.87 MHz.
  it.each(bands.map(b => [b.id, b] as const))('%s lands on its own centre frequency', (_id, band) => {
    const url = bandMapUrl(band)
    expect(url.startsWith('/spectrum/?')).toBe(true)
    expect(url).not.toContain('+')
    expect(url).not.toContain(' ')
    // Read it the way the map does (lib/deeplink/urlState.ts): URLSearchParams + parseFloat.
    const params = new URLSearchParams(url.split('?')[1])
    const f = parseFloat(params.get('f')!)
    const z = parseFloat(params.get('z')!)
    const expected = Math.sqrt(band.frequency_min * band.frequency_max)
    expect(Math.abs(f / expected - 1)).toBeLessThan(1e-3)
    expect(f).toBeGreaterThan(band.frequency_min)
    expect(f).toBeLessThan(band.frequency_max)
    expect(z).toBeGreaterThanOrEqual(MIN_ZOOM)
    expect(z).toBeLessThanOrEqual(MAX_ZOOM)
    expect(readBandParam(`?${url.split('?')[1]}`)).toBe(band.id)
  })

  it('VHF lands at 94.87 MHz, not 9.487 Hz', () => {
    const vhf = bands.find(b => b.id === 'radio-vhf')!
    expect(bandMapUrl(vhf)).toBe('/spectrum/?f=9.487e%2B7&z=16.00&band=radio-vhf')
    expect(bandMapView(vhf).centerFrequency).toBeCloseTo(9.4868e7, -4)
  })

  it('reads only a well-formed band id and removes it without touching the view', () => {
    expect(readBandParam('?f=1e8&z=2&band=radio-vhf')).toBe('radio-vhf')
    expect(readBandParam('?f=1e8&z=2')).toBeNull()
    expect(readBandParam('?band=<script>')).toBeNull()
    expect(readBandParam('?band=')).toBeNull()
    expect(withoutBandParam('?f=9.487e%2B7&z=16.00&band=radio-vhf')).toBe('f=9.487e%2B7&z=16.00')
    expect(withoutBandParam('?band=radio-vhf')).toBe('')
  })
})
