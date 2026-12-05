'use client'
// Canvas 2D helpers for the Fourier Lab. React state changes schedule one
// requestAnimationFrame draw (the same dirty-flag idea as the spectrum renderer);
// ResizeObserver keeps the backing store at devicePixelRatio.
import { useEffect, useState, useSyncExternalStore, type RefObject } from 'react'

export interface Box { w: number; h: number }

export function useElementBox(ref: RefObject<HTMLElement | null>): Box {
  const [box, setBox] = useState<Box>({ w: 0, h: 0 })
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(entries => {
      const r = entries[0].contentRect
      setBox(prev => (prev.w === r.width && prev.h === r.height ? prev : { w: r.width, h: r.height }))
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref])
  return box
}

/** Size the canvas for the box and return a context drawing in CSS pixels, or null. */
export function prepareCanvas(canvas: HTMLCanvasElement | null, box: Box): CanvasRenderingContext2D | null {
  if (!canvas || box.w <= 0 || box.h <= 0) return null
  const dpr = Math.min(window.devicePixelRatio || 1, 3)
  const w = Math.round(box.w * dpr)
  const h = Math.round(box.h * dpr)
  if (canvas.width !== w) canvas.width = w
  if (canvas.height !== h) canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, box.w, box.h)
  return ctx
}

/** Run `draw` on the next animation frame; a newer call replaces a pending one. */
export function useFrameDraw(draw: () => void, deps: unknown[]): void {
  useEffect(() => {
    const id = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
}

const REDUCED = '(prefers-reduced-motion: reduce)'

export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    cb => {
      const mq = window.matchMedia(REDUCED)
      mq.addEventListener('change', cb)
      return () => mq.removeEventListener('change', cb)
    },
    () => window.matchMedia(REDUCED).matches,
    () => false,
  )
}

let mono: string | null = null

/** The self-hosted mono font for canvas text (same idea as lib/pixi/canvasFont.ts). */
export function canvasMonoFamily(): string {
  if (mono) return mono
  const fallback = "'JetBrains Mono', ui-monospace, monospace"
  if (typeof document === 'undefined') return fallback
  const resolved = getComputedStyle(document.documentElement).getPropertyValue('--font-jetbrains-mono').trim()
  if (!resolved) return fallback
  mono = `${resolved}, ${fallback}`
  return mono
}

const PHONE = '(max-width: 720px)'

/** True at the phone layout (the same breakpoint as the CSS). False while pre-rendering. */
export function useIsPhone(): boolean {
  return useSyncExternalStore(
    cb => {
      const mq = window.matchMedia(PHONE)
      mq.addEventListener('change', cb)
      return () => mq.removeEventListener('change', cb)
    },
    () => window.matchMedia(PHONE).matches,
    () => false,
  )
}

/** A small labelled tag on a canvas, kept inside [0, width]. */
export function drawTag(
  ctx: CanvasRenderingContext2D, text: string, x: number, y: number, colour: string, width: number,
): void {
  ctx.font = `600 11px ${canvasMonoFamily()}`
  const tw = ctx.measureText(text).width + 12
  const bx = Math.min(Math.max(x - tw / 2, 2), Math.max(2, width - tw - 2))
  ctx.fillStyle = 'rgba(4,6,14,0.92)'
  ctx.strokeStyle = colour
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.roundRect(bx, y - 10, tw, 20, 6)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#f0f0ff'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, bx + 6, y + 0.5)
}
