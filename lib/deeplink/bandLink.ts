// Where a band page (/radio-vhf/ …) sends its visitor: the map, centred on the band,
// zoomed so the band fills a good part of the view, with the band selected.
import { LOG_RANGE } from '@/lib/zoom/logMapper'
import type { SpectrumBand } from '@/types/spectrum'

type BandRange = Pick<SpectrumBand, 'id' | 'frequency_min' | 'frequency_max'>

/** Query parameter naming the band to open on arrival. Read once, then removed. */
export const BAND_PARAM = 'band'

export function bandMapView(band: BandRange): { centerFrequency: number; zoomLevel: number } {
  const centerFrequency = Math.sqrt(band.frequency_min * band.frequency_max)
  const logSpan = Math.log10(band.frequency_max) - Math.log10(band.frequency_min)
  return { centerFrequency, zoomLevel: Math.max(0.5, Math.min(100, LOG_RANGE / (logSpan * 2.5))) }
}

/**
 * The redirect target of a band page. Built with URLSearchParams on purpose: the centre
 * is written as "9.487e+7", and a bare "+" in a query string reads back as a space, which
 * turned 94.87 MHz into 9.487 Hz.
 */
export function bandMapUrl(band: BandRange): string {
  const { centerFrequency, zoomLevel } = bandMapView(band)
  const params = new URLSearchParams({
    f: centerFrequency.toExponential(3),
    z: zoomLevel.toFixed(2),
    [BAND_PARAM]: band.id,
  })
  return `/spectrum/?${params.toString()}`
}

/** The band id a URL asks to open, or null. */
export function readBandParam(search: string): string | null {
  const id = new URLSearchParams(search).get(BAND_PARAM)
  return id && /^[a-z0-9-]+$/.test(id) ? id : null
}

/** The same query string without the band parameter (it is consumed on arrival). */
export function withoutBandParam(search: string): string {
  const params = new URLSearchParams(search)
  params.delete(BAND_PARAM)
  return params.toString()
}
