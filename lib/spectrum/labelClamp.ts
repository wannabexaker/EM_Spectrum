// Keeps a centred label on the canvas. A pin close to the left or right edge used to draw
// its name half outside the view ("llator" for "Oscillator"); the label now slides inward
// just far enough to be read, while the pin stays where its frequency is.

/** Smallest distance kept between a label and the edge of the view, in pixels. */
export const LABEL_EDGE_MARGIN = 6

/**
 * X for a label anchored at its centre: `x` when it fits, otherwise the nearest position
 * that keeps the whole label inside [0, viewWidth]. A label wider than the view is centred.
 */
export function clampCentredLabelX(x: number, labelWidth: number, viewWidth: number, margin = LABEL_EDGE_MARGIN): number {
  const half = labelWidth / 2
  const min = margin + half
  const max = viewWidth - margin - half
  if (min > max) return viewWidth / 2
  return Math.min(Math.max(x, min), max)
}
