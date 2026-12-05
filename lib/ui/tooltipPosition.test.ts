import { describe, it, expect } from 'vitest'
import { TOOLTIP_GAP, TOOLTIP_MARGIN, placeTooltip, type Box } from './tooltipPosition'

const VIEW = { width: 1366, height: 768 }
const TIP = { width: 220, height: 40 }
const inside = (p: { left: number; top: number }, tip = TIP, view = VIEW) =>
  p.left >= TOOLTIP_MARGIN && p.left + tip.width <= view.width - TOOLTIP_MARGIN &&
  p.top >= TOOLTIP_MARGIN && p.top + tip.height <= view.height - TOOLTIP_MARGIN

describe('placeTooltip', () => {
  it('centres under its trigger when there is room', () => {
    const trigger: Box = { left: 600, top: 100, width: 36, height: 36 }
    const p = placeTooltip(trigger, TIP, VIEW)
    expect(p.side).toBe('bottom')
    expect(p.left).toBe(600 + 18 - 110)
    expect(p.top).toBe(136 + TOOLTIP_GAP)
  })

  it('is pushed back inside at the right and left edges', () => {
    const right = placeTooltip({ left: 1320, top: 11, width: 36, height: 36 }, TIP, VIEW)
    expect(right.left + TIP.width).toBe(VIEW.width - TOOLTIP_MARGIN)
    const left = placeTooltip({ left: 4, top: 11, width: 36, height: 36 }, TIP, VIEW)
    expect(left.left).toBe(TOOLTIP_MARGIN)
  })

  it('flips above a trigger at the bottom of the window, and below one at the top', () => {
    const hud = placeTooltip({ left: 1300, top: 722, width: 36, height: 36 }, TIP, VIEW)
    expect(hud.side).toBe('top')
    expect(hud.top + TIP.height).toBe(722 - TOOLTIP_GAP)
    const header = placeTooltip({ left: 700, top: 10, width: 36, height: 36 }, TIP, VIEW, 'top')
    expect(header.side).toBe('bottom')
  })

  it('never leaves the window, wherever the trigger is and whichever side is asked for', () => {
    for (const view of [{ width: 1920, height: 1080 }, { width: 1440, height: 900 }, VIEW, { width: 375, height: 812 }]) {
      for (const tip of [TIP, { width: 250, height: 58 }, { width: 90, height: 28 }]) {
        for (let x = -20; x <= view.width; x += 37) {
          for (let y = -20; y <= view.height; y += 41) {
            for (const side of ['top', 'bottom'] as const) {
              const p = placeTooltip({ left: x, top: y, width: 36, height: 36 }, tip, view, side)
              expect(inside(p, tip, view)).toBe(true)
            }
          }
        }
      }
    }
  })

  it('does not cover its trigger whenever one side has room', () => {
    for (let y = 0; y <= VIEW.height - 36; y += 12) {
      const trigger: Box = { left: 500, top: y, width: 36, height: 36 }
      const p = placeTooltip(trigger, TIP, VIEW)
      const overlaps = p.top < trigger.top + trigger.height && p.top + TIP.height > trigger.top
      expect(overlaps).toBe(false)
    }
  })

  it('a tooltip wider than the window is at least pinned to the left margin', () => {
    const p = placeTooltip({ left: 100, top: 100, width: 36, height: 36 }, { width: 500, height: 40 }, { width: 375, height: 812 })
    expect(p.left).toBe(TOOLTIP_MARGIN)
  })
})
