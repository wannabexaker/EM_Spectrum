'use client'
// Zoom and pan for a view on a linear axis (the Fourier Lab's strip and scope), with the
// gestures and the feel of the spectrum map (hooks/useZoom.ts): the wheel zooms around the
// cursor and eases to its target, a left drag pans 1:1, a right drag up or down zooms, two
// fingers pinch, and + − ← → Home work from the keyboard. The constants below are the
// map's, so both pages respond the same.
import { useCallback, useEffect, useMemo, useRef, type RefObject } from 'react'
import { clampInterval, panInterval, zoomIntervalAt, type Interval, type IntervalLimits } from '@/lib/fourier/view'

/** ~2.2× per full wheel notch. */
const WHEEL_RATE = 0.0025
/** 100 px of right-drag ≈ 2.2×. */
const RIGHT_DRAG_RATE = 0.008
export const KEY_ZOOM_STEP = 1.35
/** Arrow keys move the view by this fraction of its width. */
export const KEY_PAN_FRACTION = 0.1
const EASE_CENTRE = 0.28
const EASE_SPAN = 0.34
/** Zoom levels offered as pills, as on the map's HUD. */
export const ZOOM_PRESETS = [1, 2, 3, 5, 10]

export interface LinearZoomOptions {
  /** Element that takes the wheel (a native, non-passive listener is attached to it). */
  targetRef: RefObject<HTMLElement | null>
  getView: () => Interval
  setView: (view: Interval) => void
  getLimits: () => IntervalLimits
  /** Left edge and width of the plot inside the target, in CSS pixels. */
  getPlot: () => { left: number; width: number }
  reducedMotion: boolean
}

export type PointerRole = 'primary' | 'right' | 'pinch'

export function useLinearZoom(options: LinearZoomOptions) {
  const opts = useRef(options)
  useEffect(() => { opts.current = options })

  const target = useRef<Interval | null>(null)
  const frame = useRef<number | null>(null)
  const touches = useRef(new Map<number, number>())
  const pinchDistance = useRef<number | null>(null)
  const rightY = useRef<number | null>(null)

  const stop = useCallback(() => {
    if (frame.current !== null) cancelAnimationFrame(frame.current)
    frame.current = null
    target.current = null
  }, [])

  /** immediate = 1:1 tracking (drag, pinch); otherwise eased, like the map's wheel. */
  const commit = useCallback((view: Interval, immediate = false) => {
    const o = opts.current
    const clamped = clampInterval(view, o.getLimits())
    if (immediate || o.reducedMotion) {
      stop()
      o.setView(clamped)
      return
    }
    target.current = clamped
    if (frame.current !== null) return
    const tick = () => {
      const goal = target.current
      if (!goal) { frame.current = null; return }
      const cur = opts.current.getView()
      const curSpan = cur.max - cur.min
      const goalSpan = goal.max - goal.min
      const centre = (cur.min + cur.max) / 2
      const goalCentre = (goal.min + goal.max) / 2
      const nextSpan = Math.exp(Math.log(curSpan) + (Math.log(goalSpan) - Math.log(curSpan)) * EASE_SPAN)
      const nextCentre = centre + (goalCentre - centre) * EASE_CENTRE
      const close =
        Math.abs(goalCentre - nextCentre) < goalSpan * 0.0008 && Math.abs(Math.log(goalSpan / nextSpan)) < 0.0008
      if (close) {
        opts.current.setView(goal)
        frame.current = null
        target.current = null
        return
      }
      opts.current.setView({ min: nextCentre - nextSpan / 2, max: nextCentre + nextSpan / 2 })
      frame.current = requestAnimationFrame(tick)
    }
    frame.current = requestAnimationFrame(tick)
  }, [stop])

  /** Where the view is heading (mid-animation) or is. */
  const base = useCallback((): Interval => target.current ?? opts.current.getView(), [])

  const valueAt = useCallback((clientX: number, view: Interval): number => {
    const el = opts.current.targetRef.current
    const plot = opts.current.getPlot()
    const left = (el?.getBoundingClientRect().left ?? 0) + plot.left
    const ratio = Math.min(Math.max((clientX - left) / Math.max(plot.width, 1), 0), 1)
    return view.min + ratio * (view.max - view.min)
  }, [])

  /** Zoom by `factor` (> 1 = in) around the pointer, or around the centre when clientX is null. */
  const zoomAt = useCallback((factor: number, clientX: number | null, immediate = false) => {
    const view = base()
    const anchor = clientX === null ? (view.min + view.max) / 2 : valueAt(clientX, view)
    commit(zoomIntervalAt(view, factor, anchor, opts.current.getLimits()), immediate)
  }, [base, commit, valueAt])

  const panByPixels = useCallback((dx: number) => {
    const view = base()
    const width = Math.max(opts.current.getPlot().width, 1)
    commit(panInterval(view, (-dx / width) * (view.max - view.min), opts.current.getLimits()), true)
  }, [base, commit])

  /** Positive = towards higher values (the right arrow). */
  const panByFraction = useCallback((fraction: number) => {
    const view = base()
    commit(panInterval(view, fraction * (view.max - view.min), opts.current.getLimits()))
  }, [base, commit])

  const animateTo = useCallback((view: Interval) => commit(view), [commit])

  // The wheel needs a native listener: React's onWheel is passive, so it cannot stop the
  // page from scrolling or zooming (same reason as in useZoom.ts).
  useEffect(() => {
    const el = options.targetRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      zoomAt(Math.exp(-e.deltaY * WHEEL_RATE), e.clientX)
    }
    const onContextMenu = (e: MouseEvent) => e.preventDefault()
    el.addEventListener('wheel', onWheel, { passive: false })
    el.addEventListener('contextmenu', onContextMenu)
    return () => {
      el.removeEventListener('wheel', onWheel)
      el.removeEventListener('contextmenu', onContextMenu)
    }
  }, [options.targetRef, zoomAt])

  useEffect(() => stop, [stop])

  /**
   * Call first in onPointerDown. 'right' and 'pinch' are handled here from then on;
   * 'primary' is the caller's (a wave to drag, a pan, a click).
   */
  const pointerDown = useCallback((e: React.PointerEvent): PointerRole => {
    if (e.pointerType === 'touch') {
      touches.current.set(e.pointerId, e.clientX)
      if (touches.current.size === 2) {
        const [a, b] = [...touches.current.values()]
        pinchDistance.current = Math.abs(a - b)
        return 'pinch'
      }
      return 'primary'
    }
    if (e.button === 2) {
      rightY.current = e.clientY
      return 'right'
    }
    return 'primary'
  }, [])

  /** Call first in onPointerMove; true means the move was a pinch or a right-drag zoom. */
  const pointerMove = useCallback((e: React.PointerEvent): boolean => {
    if (e.pointerType === 'touch' && touches.current.has(e.pointerId)) {
      touches.current.set(e.pointerId, e.clientX)
      if (touches.current.size === 2 && pinchDistance.current !== null) {
        const [a, b] = [...touches.current.values()]
        const distance = Math.abs(a - b)
        if (pinchDistance.current > 8 && distance > 8) zoomAt(distance / pinchDistance.current, (a + b) / 2, true)
        pinchDistance.current = distance
        return true
      }
      return false
    }
    if (rightY.current !== null) {
      const dy = e.clientY - rightY.current
      rightY.current = e.clientY
      // Up = in, down = out, around the centre, as on the map.
      if (dy !== 0) zoomAt(Math.exp(-dy * RIGHT_DRAG_RATE), null, true)
      return true
    }
    return false
  }, [zoomAt])

  const pointerUp = useCallback((e: React.PointerEvent) => {
    touches.current.delete(e.pointerId)
    if (touches.current.size < 2) pinchDistance.current = null
    rightY.current = null
  }, [])

  /** + − ← → A D Home, as on the map. Returns true when the key was used. */
  const key = useCallback((e: React.KeyboardEvent, home: Interval): boolean => {
    switch (e.key) {
      case '+': case '=': zoomAt(KEY_ZOOM_STEP, null); return true
      case '-': case '_': zoomAt(1 / KEY_ZOOM_STEP, null); return true
      case 'ArrowRight': case 'd': case 'D': panByFraction(KEY_PAN_FRACTION); return true
      case 'ArrowLeft': case 'a': case 'A': panByFraction(-KEY_PAN_FRACTION); return true
      case 'Home': animateTo(home); return true
      default: return false
    }
  }, [animateTo, panByFraction, zoomAt])

  return useMemo(
    () => ({ zoomAt, panByPixels, panByFraction, animateTo, pointerDown, pointerMove, pointerUp, key, valueAt }),
    [zoomAt, panByPixels, panByFraction, animateTo, pointerDown, pointerMove, pointerUp, key, valueAt],
  )
}
