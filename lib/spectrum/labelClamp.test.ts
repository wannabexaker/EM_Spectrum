import { describe, it, expect } from 'vitest'
import { LABEL_EDGE_MARGIN, clampCentredLabelX } from './labelClamp'

describe('clampCentredLabelX', () => {
  it('leaves a label alone when it fits', () => {
    expect(clampCentredLabelX(400, 80, 1000)).toBe(400)
  })

  it('slides a label inward at the left and right edges, so none of it is cut', () => {
    const left = clampCentredLabelX(10, 80, 1000)
    expect(left - 40).toBe(LABEL_EDGE_MARGIN)
    const right = clampCentredLabelX(995, 80, 1000)
    expect(right + 40).toBe(1000 - LABEL_EDGE_MARGIN)
  })

  it('keeps every label fully inside the view for any pin position', () => {
    for (const view of [966, 1040, 1366, 1920]) {
      for (const width of [30, 90, 240]) {
        for (let x = 0; x <= view; x += 7) {
          const cx = clampCentredLabelX(x, width, view)
          expect(cx - width / 2).toBeGreaterThanOrEqual(LABEL_EDGE_MARGIN - 1e-9)
          expect(cx + width / 2).toBeLessThanOrEqual(view - LABEL_EDGE_MARGIN + 1e-9)
        }
      }
    }
  })

  it('centres a label that is wider than the view', () => {
    expect(clampCentredLabelX(20, 500, 300)).toBe(150)
  })
})
