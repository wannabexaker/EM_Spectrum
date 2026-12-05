// Where a tooltip goes so that it never leaves the window: centred on its trigger, on the
// preferred side, pushed back inside at the edges and flipped to the other side when the
// preferred one has no room.

export interface Box { left: number; top: number; width: number; height: number }
export interface Size { width: number; height: number }
export type TooltipSide = 'top' | 'bottom'

export interface TooltipPlacement {
  left: number
  top: number
  side: TooltipSide
}

/** Gap between trigger and tooltip, and between tooltip and window edge, in pixels. */
export const TOOLTIP_GAP = 8
export const TOOLTIP_MARGIN = 8

export function placeTooltip(trigger: Box, tip: Size, viewport: Size, preferred: TooltipSide = 'bottom'): TooltipPlacement {
  const below = trigger.top + trigger.height + TOOLTIP_GAP
  const above = trigger.top - TOOLTIP_GAP - tip.height
  const fitsBelow = below + tip.height <= viewport.height - TOOLTIP_MARGIN
  const fitsAbove = above >= TOOLTIP_MARGIN
  let side: TooltipSide = preferred
  if (preferred === 'bottom' && !fitsBelow && fitsAbove) side = 'top'
  else if (preferred === 'top' && !fitsAbove && fitsBelow) side = 'bottom'

  const maxLeft = Math.max(TOOLTIP_MARGIN, viewport.width - TOOLTIP_MARGIN - tip.width)
  const centred = trigger.left + trigger.width / 2 - tip.width / 2
  const left = Math.min(Math.max(centred, TOOLTIP_MARGIN), maxLeft)
  // With no room on either side, stay inside the window even if that covers the trigger.
  const maxTop = Math.max(TOOLTIP_MARGIN, viewport.height - TOOLTIP_MARGIN - tip.height)
  const top = Math.min(Math.max(side === 'bottom' ? below : above, TOOLTIP_MARGIN), maxTop)
  return { left, top, side }
}
