'use client'
// A tooltip that keeps itself inside the window (lib/ui/tooltipPosition.ts). It shows on
// hover and on keyboard focus, hides on Escape, press and scroll, and is drawn in a portal
// so that no panel with overflow:hidden can cut it off.
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { placeTooltip, type TooltipPlacement, type TooltipSide } from '@/lib/ui/tooltipPosition'

interface Props {
  /** What the control does, in a word or a short sentence. */
  text: string
  side?: TooltipSide
  /** Keep it showing regardless of hover, e.g. to confirm an action for a moment. */
  forceOpen?: boolean
  /** Extra class for the wrapper (it is an inline-flex span around the control). */
  className?: string
  children: ReactNode
}

export function Tooltip({ text, side = 'bottom', forceOpen = false, className = '', children }: Props) {
  const wrapRef = useRef<HTMLSpanElement>(null)
  const tipRef = useRef<HTMLSpanElement>(null)
  const [hovered, setOpen] = useState(false)
  const open = hovered || forceOpen
  const [place, setPlace] = useState<TooltipPlacement | null>(null)
  const id = useId()

  const hide = useCallback(() => setOpen(false), [])

  // Measure once the tooltip is in the document, then put it where it fits.
  useLayoutEffect(() => {
    if (!open || !wrapRef.current || !tipRef.current) return
    const trigger = wrapRef.current.getBoundingClientRect()
    const tip = tipRef.current.getBoundingClientRect()
    setPlace(placeTooltip(
      { left: trigger.left, top: trigger.top, width: trigger.width, height: trigger.height },
      { width: tip.width, height: tip.height },
      { width: window.innerWidth, height: window.innerHeight },
      side,
    ))
  }, [open, side, text])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') hide() }
    window.addEventListener('keydown', onKey)
    window.addEventListener('scroll', hide, true)
    window.addEventListener('resize', hide)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', hide, true)
      window.removeEventListener('resize', hide)
    }
  }, [open, hide])

  return (
    <span
      ref={wrapRef}
      className={`ui-tip-wrap ${className}`.trim()}
      // Touch has no hover: a tooltip there would stay stuck after the tap.
      onPointerEnter={e => { if (e.pointerType !== 'touch') setOpen(true) }}
      onPointerLeave={hide}
      onPointerDown={hide}
      onFocus={e => { if (e.target.matches(':focus-visible')) setOpen(true) }}
      onBlur={hide}
      aria-describedby={open ? id : undefined}
    >
      {children}
      {open && typeof document !== 'undefined' && createPortal(
        <span
          ref={tipRef}
          id={id}
          role="tooltip"
          className="ui-tip"
          data-side={place?.side ?? side}
          style={place ? { left: place.left, top: place.top } : { left: 0, top: 0, visibility: 'hidden' }}
        >
          {text}
        </span>,
        document.body,
      )}
    </span>
  )
}
