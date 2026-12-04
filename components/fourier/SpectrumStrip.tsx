'use client'
// The real spectrum as the lab's keyboard. Top: all 40 decades on a log axis, coloured
// like the main map, with the work band marked. Bottom: the work band on a linear axis
// (harmonics are evenly spaced only on a linear axis), one stem per wave: x is its
// frequency, height its strength.
import { useRef, useState } from 'react'
import { useFourierStore, SIMPLE_MODE_LIMIT } from '@/store/fourierStore'
import { MAX_COMPONENTS } from '@/lib/fourier/urlState'
import { formatHz, frequencyUnit, niceStep, niceTicks } from '@/lib/fourier/axis'
import { EM_BANDS, colourFor } from '@/lib/fourier/emContext'
import { F_MIN, LOG_MIN, LOG_RANGE } from '@/lib/zoom/logMapper'
import { canvasFontFamily } from '@/lib/pixi/canvasFont'
import { prepareCanvas, useElementBox, useFrameDraw } from './canvas'

// Vertical layout in CSS pixels.
const OV_TOP = 14
const OV_BOTTOM = 38
const WORK_TOP = 58
const AXIS_H = 20
const STEM_PAD = 10
/** Half-width of a stem's hit area: 44 px touch target. */
const HIT = 22
/** Dragging this far below the strip removes the wave. */
const REMOVE_DY = 24

const DECADE_LABELS: Array<[number, string]> = [
  [-10, '10⁻¹⁰ Hz'], [0, '1 Hz'], [6, '1 MHz'], [12, '1 THz'], [18, '1 EHz'], [24, '10²⁴ Hz'],
]

function logX(f: number, w: number): number {
  return ((Math.log10(Math.max(f, F_MIN)) - LOG_MIN) / LOG_RANGE) * w
}

interface Drag { id: string; removing: boolean }

export function SpectrumStrip({ pro }: { pro: boolean }) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const box = useElementBox(wrapRef)
  const composition = useFourierStore(s => s.composition)
  const selectedId = useFourierStore(s => s.selectedId)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [limitHit, setLimitHit] = useState(false)
  const { workBand, components } = composition
  const limit = pro ? MAX_COMPONENTS : SIMPLE_MODE_LIMIT

  const baseY = box.h - AXIS_H
  const stemTop = WORK_TOP + STEM_PAD
  const xOf = (f: number) => ((f - workBand.minHz) / (workBand.maxHz - workBand.minHz)) * box.w
  const yOf = (amp: number) => baseY - amp * (baseY - stemTop)

  useFrameDraw(() => {
    const ctx = prepareCanvas(canvasRef.current, box)
    if (!ctx) return
    const { w } = box

    // Overview: the bands of the real map on a log axis.
    ctx.fillStyle = 'rgba(255,255,255,0.03)'
    ctx.fillRect(0, OV_TOP, w, OV_BOTTOM - OV_TOP)
    for (const b of EM_BANDS) {
      const x0 = logX(b.frequency_min, w)
      const x1 = logX(b.frequency_max, w)
      ctx.globalAlpha = 0.55
      ctx.fillStyle = colourFor(Math.sqrt(b.frequency_min * b.frequency_max), b.category)
      ctx.fillRect(x0, OV_TOP, Math.max(1, x1 - x0), OV_BOTTOM - OV_TOP)
    }
    ctx.globalAlpha = 1
    ctx.font = `10px ${canvasFontFamily()}`
    ctx.fillStyle = 'rgba(200,210,235,0.75)'
    ctx.textBaseline = 'top'
    for (const [dec, label] of DECADE_LABELS) {
      const x = ((dec - LOG_MIN) / LOG_RANGE) * w
      if (w < 520 && (dec === -10 || dec === 24)) continue
      ctx.fillRect(x, OV_TOP - 3, 1, 3)
      ctx.textAlign = 'center'
      ctx.fillText(label, x, 0)
    }
    // Waves as ticks on the overview.
    ctx.fillStyle = '#ffffff'
    for (const k of components) ctx.fillRect(logX(k.freqHz, w) - 0.5, OV_TOP + 4, 1, OV_BOTTOM - OV_TOP - 8)

    // The work band on the overview, and the funnel down to its linear view.
    // A band starting at 0 Hz is marked from the lowest frequency one pixel of the linear
    // view resolves, not from the bottom of the 40 decades.
    const bx0 = logX(Math.max(workBand.minHz, (workBand.maxHz - workBand.minHz) / w, F_MIN), w)
    const bx1 = Math.max(bx0 + 3, logX(workBand.maxHz, w))
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = 1.5
    ctx.strokeRect(bx0, OV_TOP - 1, bx1 - bx0, OV_BOTTOM - OV_TOP + 2)
    ctx.fillStyle = 'rgba(130,247,255,0.08)'
    ctx.beginPath()
    ctx.moveTo(bx0, OV_BOTTOM + 1)
    ctx.lineTo(bx1, OV_BOTTOM + 1)
    ctx.lineTo(w, WORK_TOP)
    ctx.lineTo(0, WORK_TOP)
    ctx.closePath()
    ctx.fill()

    // Work band: linear axis.
    ctx.fillStyle = 'rgba(255,255,255,0.035)'
    ctx.fillRect(0, WORK_TOP, w, baseY - WORK_TOP)
    const ticks = niceTicks(workBand.minHz, workBand.maxHz, Math.max(2, Math.floor(w / 95)))
    const unit = frequencyUnit(Math.max(Math.abs(workBand.minHz), Math.abs(workBand.maxHz)))
    ctx.textBaseline = 'top'
    for (const t of ticks) {
      const x = xOf(t)
      ctx.fillStyle = 'rgba(255,255,255,0.07)'
      ctx.fillRect(x, WORK_TOP, 1, baseY - WORK_TOP)
      ctx.fillStyle = 'rgba(200,210,235,0.8)'
      ctx.textAlign = x < 30 ? 'left' : x > w - 30 ? 'right' : 'center'
      ctx.fillText(`${Number((t / unit.factor).toPrecision(6))} ${unit.unit}`, x, baseY + 5)
    }
    ctx.fillStyle = 'rgba(130,247,255,0.35)'
    ctx.fillRect(0, baseY, w, 1)

    // Stems.
    let leftOut = 0
    let rightOut = 0
    for (const k of components) {
      if (k.freqHz < workBand.minHz) { leftOut++; continue }
      if (k.freqHz > workBand.maxHz) { rightOut++; continue }
      const x = xOf(k.freqHz)
      const y = yOf(k.amp)
      const removing = drag?.id === k.id && drag.removing
      const colour = removing ? '#ff4d6d' : colourFor(k.freqHz)
      ctx.globalAlpha = k.enabled ? 1 : 0.35
      ctx.strokeStyle = colour
      ctx.lineWidth = 3
      ctx.setLineDash(k.enabled ? [] : [4, 4])
      ctx.beginPath()
      ctx.moveTo(x, baseY)
      ctx.lineTo(x, y)
      ctx.stroke()
      ctx.setLineDash([])
      ctx.fillStyle = colour
      ctx.beginPath()
      ctx.arc(x, y, 6, 0, Math.PI * 2)
      ctx.fill()
      if (k.id === selectedId) {
        ctx.strokeStyle = '#ffffff'
        ctx.lineWidth = 1.5
        ctx.beginPath()
        ctx.arc(x, y, 10, 0, Math.PI * 2)
        ctx.stroke()
      }
      ctx.globalAlpha = 1
    }
    // Waves outside the work band are still in the sum: say so at the edges.
    ctx.fillStyle = '#82f7ff'
    ctx.textBaseline = 'middle'
    const midY = (WORK_TOP + baseY) / 2
    if (leftOut) { ctx.textAlign = 'left'; ctx.fillText(`◀ ${leftOut}`, 4, midY) }
    if (rightOut) { ctx.textAlign = 'right'; ctx.fillText(`${rightOut} ▶`, w - 4, midY) }
    if (drag?.removing) {
      ctx.fillStyle = '#ff4d6d'
      ctx.textAlign = 'center'
      ctx.fillText('Release to remove', w / 2, WORK_TOP + 10)
    }
  }, [box, composition, selectedId, drag])

  const local = (e: React.PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }

  const freqAt = (x: number) => {
    const span = workBand.maxHz - workBand.minHz
    const step = niceStep(span / 400)
    const raw = workBand.minHz + (Math.min(Math.max(x, 0), box.w) / box.w) * span
    // Never below the first snap step: a tap at the 0 Hz edge would otherwise round to 0
    // and clamp to F_MIN, a wave so slow the scope has to refuse the whole composition.
    return Math.max(step, F_MIN, Math.round(raw / step) * step)
  }
  const ampAt = (y: number) => Math.round(Math.min(Math.max((baseY - y) / (baseY - stemTop), 0), 1) * 100) / 100

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { x, y } = local(e)
    const store = useFourierStore.getState()
    if (y < WORK_TOP - 6) {
      // Overview: jump the work band to 0 … 2f around the frequency tapped.
      const f = Math.pow(10, LOG_MIN + (Math.min(Math.max(x, 0), box.w) / box.w) * LOG_RANGE)
      store.setWorkBand({ minHz: 0, maxHz: Number((2 * f).toPrecision(2)) })
      return
    }
    let hit: { id: string; d: number } | null = null
    for (const k of store.composition.components) {
      if (k.freqHz < workBand.minHz || k.freqHz > workBand.maxHz) continue
      const d = Math.abs(xOf(k.freqHz) - x)
      if (d <= HIT && (!hit || d < hit.d)) hit = { id: k.id, d }
    }
    let id = hit?.id ?? null
    if (!id) {
      id = store.addComponent(freqAt(x), Math.max(0.05, ampAt(y)), limit)
      setLimitHit(id === null)
      if (!id) return
    } else {
      store.select(id)
    }
    e.currentTarget.setPointerCapture(e.pointerId)
    setDrag({ id, removing: false })
  }

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drag) return
    const { x, y } = local(e)
    const removing = y > box.h + REMOVE_DY
    useFourierStore.getState().updateComponent(drag.id, removing ? {} : { freqHz: freqAt(x), amp: ampAt(y) })
    if (removing !== drag.removing) setDrag({ ...drag, removing })
  }

  const endDrag = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drag) return
    if (drag.removing) useFourierStore.getState().removeComponent(drag.id)
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
    setDrag(null)
  }

  const store = useFourierStore.getState
  const listed = components.slice(0, 6).map(k => formatHz(k.freqHz)).join(', ')
  const summary =
    `Spectrum strip. Work band ${formatHz(workBand.minHz)} to ${formatHz(workBand.maxHz)}, linear. ` +
    `${components.length} wave${components.length === 1 ? '' : 's'}${listed ? `: ${listed}` : ''}` +
    `${components.length > 6 ? ' and more' : ''}.`

  return (
    <section className="fourier-panel fourier-strip" aria-labelledby="fourier-strip-title">
      <div className="fourier-panel-head">
        <h2 id="fourier-strip-title" className="fourier-panel-title">Spectrum</h2>
        <span className="fourier-panel-meta">
          Work band {formatHz(workBand.minHz)} – {formatHz(workBand.maxHz)} (linear)
        </span>
        <div className="fourier-strip-tools" role="group" aria-label="Work band">
          <button type="button" className="fourier-btn" onClick={() => store().zoomWorkBand(0.5)} aria-label="Zoom the work band in">+</button>
          <button type="button" className="fourier-btn" onClick={() => store().zoomWorkBand(2)} aria-label="Zoom the work band out">−</button>
          <button type="button" className="fourier-btn" onClick={() => store().fitWorkBand()}>Fit</button>
        </div>
      </div>
      <div ref={wrapRef} className="fourier-strip-canvas">
        <canvas
          ref={canvasRef}
          role="img"
          aria-label={summary}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        />
      </div>
      <p className="fourier-hint">
        Tap empty space to add a wave; higher means stronger. Drag a stem to change it, or drag it
        off the bottom to remove it. Tap the top bar to jump to another part of the spectrum.
      </p>
      {limitHit && (
        <p className="fourier-notice" role="status">
          {pro
            ? `The lab holds up to ${MAX_COMPONENTS} waves.`
            : `Educational mode holds up to ${SIMPLE_MODE_LIMIT} waves. Switch to Professional for up to ${MAX_COMPONENTS}.`}
        </p>
      )}
    </section>
  )
}
