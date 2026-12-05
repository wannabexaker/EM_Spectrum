'use client'
// Step 1: pick your waves. Top: the whole spectrum, 1 Hz to 10²⁶ Hz on a log axis, with the
// current view marked. Below it the view itself on a linear axis (harmonics are evenly
// spaced only on a linear axis): one numbered dot per wave, x = frequency, height = strength.
// Click to add, drag a dot to change it. Zoom and pan work as on the spectrum map.
import { useMemo, useRef, useState } from 'react'
import { useFourierStore, SIMPLE_MODE_LIMIT } from '@/store/fourierStore'
import { MAX_COMPONENTS } from '@/lib/fourier/urlState'
import { fitWorkBand, formatHz, frequencyUnit, niceStep, niceTicks } from '@/lib/fourier/axis'
import { SPECTRUM_REGIONS, inkOn, plainName, shortBandName, withAlpha } from '@/lib/fourier/emContext'
import { bandToInterval, freeFrequency, intervalToBand } from '@/lib/fourier/view'
import { BAND_COLORS, getVisibleSpectrumGradient } from '@/lib/pixi/colorMapper'
import { F_MAX, F_MIN } from '@/lib/zoom/logMapper'
import { useLinearZoom } from '@/hooks/useLinearZoom'
import { canvasFontFamily } from '@/lib/pixi/canvasFont'
import { canvasMonoFamily, drawTag, prepareCanvas, useElementBox, useFrameDraw, useIsPhone, usePrefersReducedMotion } from './canvas'
import { ZoomPills } from './ZoomPills'

// Vertical layout of the canvas in CSS pixels.
const FUNNEL = 14
const AXIS_H = 22
const TOP_PAD = 16
/** Half-width of a dot's hit area: a 44 px touch target. */
const HIT = 22
/** A press that moves less than this is a click, not a drag. */
const CLICK_SLOP = 4

// The whole-spectrum bar covers the electromagnetic bands, 1 Hz to 10²⁶ Hz.
const NAV_LOG_MIN = 0
const NAV_LOG_MAX = 26
const navPercent = (f: number) =>
  ((Math.log10(Math.min(Math.max(f, 1), F_MAX)) - NAV_LOG_MIN) / (NAV_LOG_MAX - NAV_LOG_MIN)) * 100
const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`

interface Ghost { x: number; y: number; freqHz: number }
type Drag =
  | { mode: 'wave'; id: string }
  | { mode: 'pending' | 'pan'; startX: number; startY: number; lastX: number }

interface Props {
  pro: boolean
  /** One colour per wave, same order as the composition. */
  colours: string[]
  /** Show the first-visit hint on the strip. */
  hint: boolean
  /** The visitor added a wave (the hint has done its job). */
  onAdd: () => void
}

export function SpectrumStrip({ pro, colours, hint, onAdd }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const navRef = useRef<HTMLDivElement>(null)
  const box = useElementBox(wrapRef)
  const navBox = useElementBox(navRef)
  const composition = useFourierStore(s => s.composition)
  const selectedId = useFourierStore(s => s.selectedId)
  const hoverId = useFourierStore(s => s.hoverId)
  const limitHit = useFourierStore(s => s.limitHit)
  const [ghost, setGhost] = useState<Ghost | null>(null)
  const [dragging, setDragging] = useState(false)
  const drag = useRef<Drag | null>(null)
  const phone = useIsPhone()
  const reducedMotion = usePrefersReducedMotion()
  const { workBand, components } = composition
  const limit = pro ? MAX_COMPONENTS : SIMPLE_MODE_LIMIT

  const baseY = box.h - AXIS_H
  const topY = FUNNEL + TOP_PAD
  const span = workBand.maxHz - workBand.minHz
  const xOf = (f: number) => ((f - workBand.minHz) / span) * box.w
  const yOf = (amp: number) => baseY - amp * (baseY - topY)
  const dense = components.length > 14 || (components.length > 0 && box.w / components.length < 30)

  const fit = useMemo(() => fitWorkBand(components), [components])
  const zoomLevel = (fit.maxHz - fit.minHz) / span

  const zoom = useLinearZoom({
    targetRef: canvasRef,
    getView: () => bandToInterval(useFourierStore.getState().composition.workBand),
    setView: v => useFourierStore.getState().setWorkBand(intervalToBand(v)),
    getLimits: () => {
      const b = useFourierStore.getState().composition.workBand
      return { lo: 0, hi: F_MAX, minSpan: Math.max(b.maxHz * 1e-7, F_MIN), maxSpan: F_MAX }
    },
    getPlot: () => ({ left: 0, width: wrapRef.current?.clientWidth ?? 1 }),
    reducedMotion,
  })

  const pickZoom = (level: number) => {
    if (level === 1) return zoom.animateTo(bandToInterval(fit))
    const half = (fit.maxHz - fit.minHz) / level / 2
    const centre = Math.max((workBand.minHz + workBand.maxHz) / 2, half)
    zoom.animateTo({ min: centre - half, max: centre + half })
  }

  // Where the view sits on the whole-spectrum bar. A view starting at 0 Hz is marked from
  // the lowest frequency one pixel of the strip resolves, not from the bar's left edge.
  const lensFrom = navPercent(Math.max(workBand.minHz, span / 400))
  const lensTo = navPercent(workBand.maxHz)
  const viewMid = Math.sqrt(Math.max(workBand.minHz, span / 400) * workBand.maxHz)
  const region = SPECTRUM_REGIONS.find(r => viewMid >= r.minHz && viewMid < r.maxHz)

  useFrameDraw(() => {
    const ctx = prepareCanvas(canvasRef.current, box)
    if (!ctx) return
    const { w } = box
    const mono = canvasMonoFamily()

    // Funnel from the marked view on the bar down to the strip.
    const lx0 = (lensFrom / 100) * w
    const lx1 = Math.max((lensTo / 100) * w, lx0 + 8)
    const fg = ctx.createLinearGradient(0, 0, 0, FUNNEL)
    fg.addColorStop(0, 'rgba(255,255,255,0.22)')
    fg.addColorStop(1, 'rgba(130,247,255,0.04)')
    ctx.fillStyle = fg
    ctx.beginPath()
    ctx.moveTo(lx0, 0)
    ctx.lineTo(lx1, 0)
    ctx.lineTo(w, FUNNEL)
    ctx.lineTo(0, FUNNEL)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = 'rgba(255,255,255,0.03)'
    ctx.fillRect(0, FUNNEL, w, baseY - FUNNEL)

    // Strength guides.
    ctx.font = `10px ${mono}`
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'right'
    for (const [amp, label] of (pro ? [[1, 'A = 1'], [0.5, '0.5']] : [[1, 'strong'], [0.5, '']]) as Array<[number, string]>) {
      ctx.strokeStyle = 'rgba(255,255,255,0.08)'
      ctx.setLineDash([3, 5])
      ctx.beginPath()
      ctx.moveTo(0, yOf(amp))
      ctx.lineTo(w, yOf(amp))
      ctx.stroke()
      ctx.setLineDash([])
      ctx.fillStyle = 'rgba(154,163,192,0.8)'
      ctx.fillText(label, w - 4, yOf(amp) - 8)
    }
    if (!pro) {
      ctx.fillStyle = 'rgba(154,163,192,0.8)'
      ctx.fillText('weak', w - 4, baseY - 9)
    }

    // Frequency axis.
    const unit = frequencyUnit(Math.max(Math.abs(workBand.minHz), Math.abs(workBand.maxHz)))
    ctx.textBaseline = 'top'
    for (const t of niceTicks(workBand.minHz, workBand.maxHz, Math.max(2, Math.floor(w / 110)))) {
      const x = xOf(t)
      ctx.fillStyle = 'rgba(255,255,255,0.06)'
      ctx.fillRect(x, FUNNEL, 1, baseY - FUNNEL)
      ctx.fillStyle = 'rgba(190,200,228,0.85)'
      ctx.textAlign = x < 30 ? 'left' : x > w - 30 ? 'right' : 'center'
      ctx.fillText(`${Number((t / unit.factor).toPrecision(6))} ${unit.unit}`, x, baseY + 6)
    }
    ctx.fillStyle = 'rgba(130,247,255,0.4)'
    ctx.fillRect(0, baseY, w, 1)

    if (components.length === 0) {
      ctx.strokeStyle = 'rgba(130,247,255,0.5)'
      ctx.setLineDash([6, 6])
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.roundRect(w * 0.14, topY - 4, w * 0.72, Math.max(20, baseY - topY - 6), 12)
      ctx.stroke()
      ctx.setLineDash([])
      ctx.fillStyle = '#f0f0ff'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = `600 ${w < 500 ? 14 : 16}px ${canvasFontFamily()}`
      ctx.fillText(`${phone ? 'Tap' : 'Click'} anywhere here to add your first wave`, w / 2, (topY + baseY) / 2 - 10)
      ctx.font = `12px ${canvasFontFamily()}`
      ctx.fillStyle = 'rgba(154,163,192,0.95)'
      ctx.fillText('left = slow wave · right = fast wave · higher = stronger', w / 2, (topY + baseY) / 2 + 13)
      return
    }

    // One stem and numbered dot per wave.
    let left = 0
    let right = 0
    components.forEach((k, i) => {
      if (k.freqHz < workBand.minHz) { left++; return }
      if (k.freqHz > workBand.maxHz) { right++; return }
      const r = dense ? 5.5 : 12
      const colour = colours[i]
      const hot = k.id === hoverId || k.id === selectedId
      // A dot at the very edge stays fully on the strip, so it can still be grabbed.
      const x = Math.min(Math.max(xOf(k.freqHz), r + 1), w - r - 1)
      const y = yOf(k.amp)
      ctx.globalAlpha = (k.enabled ? 1 : 0.35) * (hoverId !== null && !hot ? 0.4 : 1)
      const sg = ctx.createLinearGradient(0, y, 0, baseY)
      sg.addColorStop(0, colour)
      sg.addColorStop(1, withAlpha(colour, 0.25))
      ctx.strokeStyle = sg
      ctx.lineWidth = hot ? 4 : 3
      ctx.setLineDash(k.enabled ? [] : [4, 4])
      ctx.beginPath()
      ctx.moveTo(x, baseY)
      ctx.lineTo(x, y)
      ctx.stroke()
      ctx.setLineDash([])
      const radius = dense && hot ? 8 : r
      if (hot) { ctx.shadowColor = colour; ctx.shadowBlur = 16 }
      ctx.fillStyle = colour
      ctx.beginPath()
      ctx.arc(x, y, radius, 0, Math.PI * 2)
      ctx.fill()
      ctx.shadowBlur = 0
      if (k.id === selectedId) {
        ctx.strokeStyle = '#ffffff'
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.arc(x, y, radius + 3.5, 0, Math.PI * 2)
        ctx.stroke()
      }
      if (!dense || hot) {
        ctx.fillStyle = inkOn(colour)
        ctx.font = `700 ${dense ? 9 : 11}px ${mono}`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(String(i + 1), x, y + 0.5)
      }
      ctx.globalAlpha = 1
    })

    // Waves outside the view are still in the sum: say so at the edges.
    ctx.fillStyle = '#82f7ff'
    ctx.font = `600 11px ${mono}`
    ctx.textBaseline = 'middle'
    if (left) { ctx.textAlign = 'left'; ctx.fillText(`◀ ${left} more`, 6, FUNNEL + 10) }
    if (right) { ctx.textAlign = 'right'; ctx.fillText(`${right} more ▶`, w - 6, FUNNEL + 10) }

    const focusId = hoverId ?? selectedId
    const fi = components.findIndex(k => k.id === focusId)
    const fw = components[fi]
    if (fw && fw.freqHz >= workBand.minHz && fw.freqHz <= workBand.maxHz && !ghost) {
      const strength = pro ? `A ${Number(fw.amp.toFixed(2))}` : `strength ${Math.round(fw.amp * 100)}%`
      drawTag(ctx, `${formatHz(fw.freqHz, 7)} · ${strength}`, xOf(fw.freqHz), Math.max(yOf(fw.amp) - (dense ? 22 : 28), FUNNEL + 12), colours[fi], w)
    }
    if (ghost) {
      ctx.strokeStyle = 'rgba(240,240,255,0.7)'
      ctx.setLineDash([4, 4])
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(ghost.x, baseY)
      ctx.lineTo(ghost.x, ghost.y)
      ctx.stroke()
      ctx.setLineDash([])
      ctx.beginPath()
      ctx.arc(ghost.x, ghost.y, 12, 0, Math.PI * 2)
      ctx.stroke()
      ctx.fillStyle = '#f0f0ff'
      ctx.font = `700 14px ${mono}`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('+', ghost.x, ghost.y + 1)
      const name = pro ? shortBandName(ghost.freqHz) : plainName(ghost.freqHz)
      drawTag(ctx, `add ${formatHz(ghost.freqHz)} · ${name}`, ghost.x, Math.max(ghost.y - 28, FUNNEL + 12), '#f0f0ff', w)
    }
  }, [box, composition, selectedId, hoverId, ghost, colours, pro, phone, lensFrom, lensTo])

  const local = (e: React.PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  const snapStep = () => niceStep(span / 400)
  const freqAt = (x: number) => {
    const step = snapStep()
    const raw = workBand.minHz + (Math.min(Math.max(x, 0), box.w) / box.w) * span
    // Never below the first snap step: a click at the 0 Hz edge would otherwise round to 0.
    return Math.max(step, F_MIN, Math.round(raw / step) * step)
  }
  const ampAt = (y: number) => Math.round(Math.min(Math.max((baseY - y) / (baseY - topY), 0.05), 1) * 100) / 100
  const hitAt = (x: number, y: number): string | null => {
    if (y <= FUNNEL) return null
    let best: { id: string; d: number } | null = null
    for (const k of components) {
      if (k.freqHz < workBand.minHz || k.freqHz > workBand.maxHz) continue
      const d = Math.abs(xOf(k.freqHz) - x)
      if (d <= HIT && (!best || d < best.d)) best = { id: k.id, d }
    }
    return best?.id ?? null
  }

  const addAt = (freqHz: number, amp: number): string | null => {
    const id = useFourierStore.getState().addComponent(freqHz, amp, limit)
    if (id) onAdd()
    return id
  }

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const role = zoom.pointerDown(e)
    e.currentTarget.setPointerCapture(e.pointerId)
    setGhost(null)
    if (role !== 'primary') { drag.current = null; setDragging(false); return }
    const { x, y } = local(e)
    const hit = hitAt(x, y)
    if (hit) {
      useFourierStore.getState().select(hit)
      drag.current = { mode: 'wave', id: hit }
      setDragging(true)
    } else if (y > FUNNEL) {
      drag.current = { mode: 'pending', startX: e.clientX, startY: e.clientY, lastX: e.clientX }
    }
  }

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (zoom.pointerMove(e)) { drag.current = null; return }
    const { x, y } = local(e)
    const d = drag.current
    if (d?.mode === 'wave') {
      useFourierStore.getState().updateComponent(d.id, { freqHz: freqAt(x), amp: ampAt(y) })
      return
    }
    if (d) {
      if (d.mode === 'pending' && Math.hypot(e.clientX - d.startX, e.clientY - d.startY) > CLICK_SLOP) {
        d.mode = 'pan'
        setDragging(true)
      }
      if (d.mode === 'pan') { zoom.panByPixels(e.clientX - d.lastX); d.lastX = e.clientX }
      return
    }
    if (e.pointerType === 'touch') return
    const hit = hitAt(x, y)
    useFourierStore.getState().setHover(hit)
    setGhost(!hit && y > FUNNEL && y < baseY ? { x, y: yOf(ampAt(y)), freqHz: freqAt(x) } : null)
  }

  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    zoom.pointerUp(e)
    const d = drag.current
    drag.current = null
    setDragging(false)
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
    // A press that did not move is a click on empty strip: add a wave there.
    if (d?.mode === 'pending' && e.type === 'pointerup') {
      const { x, y } = local(e)
      addAt(freqAt(x), ampAt(y))
    }
  }

  const onPointerLeave = () => {
    if (drag.current) return
    setGhost(null)
    useFourierStore.getState().setHover(null)
  }

  // Everything the pointer can do on the strip, from the keyboard.
  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget || e.ctrlKey || e.metaKey || e.altKey) return
    const store = useFourierStore.getState()
    const list = store.composition.components
    const index = list.findIndex(k => k.id === store.selectedId)
    const selected = list[index]
    const done = () => e.preventDefault()
    switch (e.key) {
      case 'Enter': case 'n': case 'N':
        addAt(freeFrequency(list, store.composition.workBand), 0.5)
        return done()
      case 'Delete': case 'Backspace':
        if (selected) { store.removeComponent(selected.id); done() }
        return
      case 'Escape':
        if (selected) { store.select(null); done() }
        return
      case 'PageDown': case ']':
        if (list.length) { store.select(list[(index + 1) % list.length].id); done() }
        return
      case 'PageUp': case '[':
        if (list.length) { store.select(list[(index - 1 + list.length) % list.length].id); done() }
        return
      case 'ArrowUp': case 'ArrowDown':
        if (selected) {
          const stepAmp = (e.shiftKey ? 0.01 : 0.05) * (e.key === 'ArrowUp' ? 1 : -1)
          store.updateComponent(selected.id, { amp: Math.round((selected.amp + stepAmp) * 100) / 100 })
          done()
        }
        return
      case 'ArrowLeft': case 'ArrowRight':
        if (selected) {
          const stepHz = snapStep() * (e.shiftKey ? 10 : 1) * (e.key === 'ArrowRight' ? 1 : -1)
          store.updateComponent(selected.id, { freqHz: Math.max(snapStep(), selected.freqHz + stepHz) })
          return done()
        }
        break
    }
    // No wave selected (or a zoom key): the keys of the spectrum map.
    if (zoom.key(e, bandToInterval(fit))) done()
  }

  const goTo = (e: React.MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const ratio = Math.min(Math.max((e.clientX - r.left) / r.width, 0), 1)
    const f = Math.pow(10, NAV_LOG_MIN + ratio * (NAV_LOG_MAX - NAV_LOG_MIN))
    zoom.animateTo({ min: 0, max: Number((2 * f).toPrecision(2)) })
  }

  const listed = components.slice(0, 6).map(k => formatHz(k.freqHz)).join(', ')
  const summary =
    `Spectrum strip, ${formatHz(workBand.minHz)} to ${formatHz(workBand.maxHz)}, linear. ` +
    `${components.length} wave${components.length === 1 ? '' : 's'}${listed ? `: ${listed}` : ''}` +
    `${components.length > 6 ? ' and more' : ''}.`

  const selectedIndex = components.findIndex(k => k.id === selectedId)
  const selected = components[selectedIndex]
  const showHint = hint && components.length === 1 && box.w > 0 && !dragging
  const hintX = box.w * 0.76
  const hintY = yOf(0.5)
  const hintLeft = Math.min(hintX, box.w - 122)

  return (
    <section className="fl-panel fl-pick" aria-labelledby="fl-pick-title">
      <div className="fl-step-head">
        <span className="fl-badge" aria-hidden>1</span>
        <div className="fl-step-text">
          <h2 id="fl-pick-title">{pro ? 'Frequency domain' : 'Pick your waves'}</h2>
          <p className="fl-sub" id="fl-pick-help">
            {pro
              ? 'One stem per sine term: x = f (linear), height = amplitude.'
              : 'Click the strip to add a wave. Drag a dot: sideways changes its frequency, up makes it stronger.'}
          </p>
        </div>
        <div className="fl-tools fl-desk">
          <ZoomPills level={zoomLevel} onPick={pickZoom} what="the strip" />
        </div>
      </div>

      <div className="fl-nav">
        <div className="fl-nav-head">
          <span className="fl-nav-label">The whole spectrum</span>
          <span className="fl-nav-here">
            {!pro && !phone && 'You are looking at '}
            {pro && !phone && 'View '}
            <b>{formatHz(workBand.minHz)} – {formatHz(workBand.maxHz)}</b>
            {pro ? ' · linear' : region ? ` · ${region.label.toLowerCase()}` : ''}
          </span>
        </div>
        <div ref={navRef} className="fl-nav-bar" onClick={goTo} role="presentation">
          {SPECTRUM_REGIONS.map((r, i) => {
            const leftPct = navPercent(r.minHz)
            const widthPct = navPercent(r.maxHz) - leftPct
            const px = (widthPct / 100) * navBox.w
            return (
              <button
                key={r.id}
                type="button"
                className={`fl-seg${region?.id === r.id ? ' here' : ''}${i === SPECTRUM_REGIONS.length - 1 ? ' last' : ''}`}
                style={{
                  left: `${leftPct}%`,
                  width: `${widthPct}%`,
                  background: r.id === 'visible' ? getVisibleSpectrumGradient().replace('to right', 'to left') : hex(BAND_COLORS[r.id]),
                }}
                title={`Go to ${r.label.toLowerCase()}`}
                aria-label={`Go to ${r.label.toLowerCase()}`}
                tabIndex={-1}
              >
                {px > 78 ? r.label : px > 22 ? r.short : ''}
              </button>
            )
          })}
          {components.map(k => (
            <span key={k.id} className="fl-nav-tick" style={{ left: `${navPercent(k.freqHz)}%` }} aria-hidden />
          ))}
          <span
            className="fl-lens"
            style={{ left: `calc(${lensFrom}% - 2px)`, width: `max(8px, calc(${lensTo - lensFrom}% + 4px))` }}
            aria-hidden
          />
        </div>
      </div>

      <div
        ref={wrapRef}
        className={`fl-cv fl-cv-strip${dragging ? ' dragging' : ''}`}
        tabIndex={0}
        role="group"
        aria-label="Spectrum strip"
        aria-describedby="fl-strip-keys"
        onKeyDown={onKeyDown}
      >
        <canvas
          ref={canvasRef}
          role="img"
          aria-label={summary}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onPointerLeave={onPointerLeave}
        />
        {showHint && (
          <>
            <span className="fl-pulse" style={{ left: hintX, top: hintY }} aria-hidden />
            <span
              className="fl-nudge"
              style={{ left: hintLeft, top: hintY - 24, '--tip': `calc(50% + ${hintX - hintLeft}px)` } as React.CSSProperties}
              role="note"
            >
              Try it: {phone ? 'tap' : 'click'} here to add a second wave
              <small>then watch the bright line {phone ? 'above' : 'below'} change</small>
            </span>
          </>
        )}
      </div>
      <p id="fl-strip-keys" className="fl-sr">
        Keyboard: Enter adds a wave. Page Up and Page Down choose a wave. With a wave chosen, left and
        right arrows change its frequency, up and down its strength, Delete removes it, Escape lets go.
        Plus and minus zoom, Home shows all waves; with no wave chosen the arrows move the view.
      </p>

      <div className="fl-strip-foot">
        <ZoomPills level={zoomLevel} onPick={pickZoom} what="the strip" />
        {selected ? (
          <label
            className="fl-mini"
            style={{ '--row-c': colours[selectedIndex], '--row-ink': inkOn(colours[selectedIndex]) } as React.CSSProperties}
          >
            <span className="fl-dot">{selectedIndex + 1}</span>
            <input
              type="range" min={0} max={1} step={0.01} value={selected.amp}
              aria-label={`Strength of wave ${selectedIndex + 1}`}
              onChange={e => useFourierStore.getState().updateComponent(selected.id, { amp: Number(e.currentTarget.value) })}
            />
            <output>{Math.round(selected.amp * 100)}%</output>
          </label>
        ) : (
          <span className="fl-foot-hint">Tap the strip to add a wave. Tap a dot to adjust it.</span>
        )}
      </div>

      {limitHit && (
        <p className="fl-notice" role="status">
          {pro
            ? `The lab holds up to ${MAX_COMPONENTS} waves.`
            : `Educational mode holds up to ${SIMPLE_MODE_LIMIT} waves you add. Switch to Professional for up to ${MAX_COMPONENTS}.`}
        </p>
      )}
    </section>
  )
}
