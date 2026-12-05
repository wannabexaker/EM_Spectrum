// The zoom readout and the preset buttons (1 2 3 5 10) of the map's HUD and of the Fourier
// Lab. A preset is highlighted only when the readout shows exactly that number, so the two
// can never disagree ("x6 zoom" next to a lit "5").

export const ZOOM_PRESETS = [1, 2, 3, 5, 10]

/** "1", "2.5", "16", "1137": the zoom factor as the readout writes it. */
export function formatZoom(zoom: number): string {
  if (zoom >= 1000) return String(Math.round(zoom))
  if (zoom >= 10) return zoom.toFixed(1).replace(/\.0$/, '')
  return zoom.toFixed(2).replace(/\.?0+$/, '')
}

/** The preset the current zoom is at, or null when it is between presets. */
export function activeZoomPreset(zoom: number, presets: number[] = ZOOM_PRESETS): number | null {
  const shown = formatZoom(zoom)
  return presets.find(p => String(p) === shown) ?? null
}
