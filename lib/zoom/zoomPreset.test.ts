import { describe, it, expect } from 'vitest'
import { ZOOM_PRESETS, activeZoomPreset, formatZoom } from './zoomPreset'

describe('zoom readout and presets', () => {
  it('writes the zoom factor without trailing zeros', () => {
    expect(formatZoom(1)).toBe('1')
    expect(formatZoom(2.5)).toBe('2.5')
    expect(formatZoom(6)).toBe('6')
    expect(formatZoom(1.35)).toBe('1.35')
    expect(formatZoom(16)).toBe('16')
    expect(formatZoom(27.24)).toBe('27.2')
    expect(formatZoom(1137.4)).toBe('1137')
  })

  it('highlights a preset only at that zoom', () => {
    for (const p of ZOOM_PRESETS) expect(activeZoomPreset(p)).toBe(p)
    // The case from the review: zoom 6 used to light up "5".
    expect(activeZoomPreset(6)).toBeNull()
    expect(activeZoomPreset(4)).toBeNull()
    expect(activeZoomPreset(1.5)).toBeNull()
    expect(activeZoomPreset(16)).toBeNull()
    expect(activeZoomPreset(0.5)).toBeNull()
  })

  it('never disagrees with the readout, at any zoom', () => {
    for (let z = 0.5; z <= 60; z += 0.0137) {
      const active = activeZoomPreset(z)
      if (active !== null) expect(formatZoom(z)).toBe(String(active))
      else expect(ZOOM_PRESETS.map(String)).not.toContain(formatZoom(z))
    }
  })
})
