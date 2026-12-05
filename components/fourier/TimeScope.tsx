'use client'
// Step 2: what the waves add up to. A thin line per wave, a bright line for the sum, on a
// real time axis. Everything is drawn as the minimum and maximum of the true signal per
// pixel column (lib/fourier/envelope.ts), so a wave too fast for the picture shows as a
// band instead of being refused; a magnifier then shows the periods inside a marked slice.
// Zoom and pan work as on the spectrum map.
import { useMemo, useRef, useState } from 'react'
import { useFourierStore } from '@/store/fourierStore'
import { DEFAULT_BUDGET, columnExtents, extentsPeak, type ColumnExtents } from '@/lib/fourier/envelope'
import { formatHz, niceTicks } from '@/lib/fourier/axis'
import { REGIME_NOTE, detectionRegime, inkOn, withAlpha } from '@/lib/fourier/emContext'
import { FOURIER_PRESETS, getPreset } from '@/lib/fourier/presets'
import {
  activeFrequencies, countInWords, formatTime, planWindow, timeInWords, timeUnit, type WindowPlan,
} from '@/lib/fourier/timeScale'
import { resolveTimeView, scopeRange, timeLimits, type Interval } from '@/lib/fourier/view'
import { useLinearZoom } from '@/hooks/useLinearZoom'
import type { FourierComponent } from '@/types/fourier'
import { canvasMonoFamily, prepareCanvas, useElementBox, useFrameDraw, useIsPhone, usePrefersReducedMotion } from './canvas'
import { ZoomPills } from './ZoomPills'

const PAD_X = 8
const PAD_TOP = 8
const AXIS_H = 22
/**
 * Top of the curves while the legend is shown (desktop): .fl-legend sits at top 12px and is
 * about 20px tall, so a wave at full strength would otherwise run under it.
 */
const LEGEND_SPACE = 36
/** Below this many pixels per period a wave cannot be read as a line. */
const READABLE_PX = 5
/** Periods of the fastest wave the magnifier shows. */
const MAG_PERIODS = 4
const CLICK_SLOP = 4
/** Past this many wave-columns the scope draws every second or third pixel. */
const COLUMN_BUDGET = 24000
const MAX_TERMS_SHOWN = 4
/** Work cap (lib/fourier/envelope.ts) for the dotted target and for the magnifier. */
const SIDE_BUDGET = 750_000

type Drag = { mode: 'slice' } | { mode: 'pending' | 'pan'; startX: number; lastX: number }

interface Wave { c: FourierComponent; index: number; colour: string }

function shape(
  ctx: CanvasRenderingContext2D, ext: ColumnExtents, x0: number, stepPx: number, mid: number, scale: number,
  stroke: string, lineWidth: number, fill: string | null, glow: boolean,
) {
  const cols = ext.lo.length
  ctx.beginPath()
  for (let c = 0; c < cols; c++) ctx[c ? 'lineTo' : 'moveTo'](x0 + (c + 0.5) * stepPx, mid - ext.hi[c] * scale)
  for (let c = cols - 1; c >= 0; c--) ctx.lineTo(x0 + (c + 0.5) * stepPx, mid - ext.lo[c] * scale)
  ctx.closePath()
  if (fill) { ctx.fillStyle = fill; ctx.fill() }
  ctx.strokeStyle = stroke
  ctx.lineWidth = lineWidth
  ctx.lineJoin = 'round'
  if (glow) { ctx.shadowColor = '#00d4ff'; ctx.shadowBlur = 12 }
  ctx.stroke()
  ctx.shadowBlur = 0
}

interface Props {
  plan: WindowPlan | null
  pro: boolean
  /** One colour per wave, same order as the composition. */
  colours: string[]
}

export function TimeScope({ plan, pro, colours }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const box = useElementBox(wrapRef)
  const components = useFourierStore(s => s.composition.components)
  const dc = useFourierStore(s => s.composition.dc)
  const presetId = useFourierStore(s => s.presetId)
  const selectedId = useFourierStore(s => s.selectedId)
  const hoverId = useFourierStore(s => s.hoverId)
  const buildCount = useFourierStore(s => s.buildCount)
  const showParts = useFourierStore(s => s.showParts)
  const storedView = useFourierStore(s => s.timeView)
  const sliceAt = useFourierStore(s => s.sliceAt)
  const phone = useIsPhone()
  const reducedMotion = usePrefersReducedMotion()
  const drag = useRef<Drag | null>(null)
  const [dragging, setDragging] = useState(false)

  const all = useMemo<Wave[]>(
    () => components.map((c, index) => ({ c, index, colour: colours[index] ?? '#82f7ff' })).filter(w => w.c.enabled && w.c.amp > 0),
    [components, colours],
  )
  const shown = buildCount === null ? all.length : Math.min(Math.max(buildCount, 1), all.length)
  const included = useMemo(() => all.slice(0, shown), [all, shown])

  const view = useMemo<Interval | null>(() => (plan ? resolveTimeView(storedView, plan) : null), [plan, storedView])
  const duration = view ? view.max - view.min : 0
  const full = plan?.grid.durationS ?? 0
  const zoomLevel = duration > 0 ? full / duration : 1

  const plotW = Math.max(0, box.w - 2 * PAD_X)
  const stepPx = all.length * plotW > COLUMN_BUDGET * 2 ? 3 : all.length * plotW > COLUMN_BUDGET ? 2 : 1
  const cols = Math.max(1, Math.floor(plotW / stepPx))
  const pxPerPeriod = plan && duration > 0 ? plotW / (plan.fHigh * duration) : Infinity
  const band = !!plan && plotW > 0 && pxPerPeriod < READABLE_PX
  const magDuration = plan ? MAG_PERIODS / plan.fHigh : 0
  const magStart = view ? Math.min(Math.max(view.min + sliceAt * duration - magDuration / 2, view.min), view.max - magDuration) : 0

  // The vertical scale comes from the whole pattern, so it holds still while you zoom,
  // pan or step through the sum, and a wave's strength shows as its height.
  const range = useMemo(() => {
    if (!plan || all.length === 0) return 1
    return scopeRange(extentsPeak(columnExtents(all.map(w => w.c), dc, 0, plan.grid.durationS, 480)))
  }, [all, dc, plan])

  const drawn = useMemo(() => {
    if (!view || plotW <= 0) return null
    const waves = (list: Wave[]) => list.map(w => w.c)
    // The main picture gets the default work cap, the dotted target and the magnifier a
    // smaller one each, so one frame stays quick however many waves a shared link holds.
    const make = (start: number, span: number, budget: number) => ({
      sum: columnExtents(waves(included), dc, start, span, cols, { budget }),
      ghost: included.length < all.length ? columnExtents(waves(all), dc, start, span, cols, { budget: SIDE_BUDGET }) : null,
    })
    return { main: make(view.min, duration, DEFAULT_BUDGET), mag: band ? make(magStart, magDuration, SIDE_BUDGET) : null }
  }, [view, plotW, included, all, dc, cols, duration, band, magStart, magDuration])

  // The zoom hook reads the view from the store, not from this render: its animation
  // frames can run before React has committed the previous one.
  const zoom = useLinearZoom({
    targetRef: canvasRef,
    getView: () => {
      const s = useFourierStore.getState()
      const p = planWindow(activeFrequencies(s.composition.components))
      return p ? resolveTimeView(s.timeView, p) : { min: 0, max: 1 }
    },
    setView: v => {
      const s = useFourierStore.getState()
      const p = planWindow(activeFrequencies(s.composition.components))
      // The whole pattern is stored as "no view", so it stays whole when the waves change.
      const whole = !p || (v.min <= p.grid.durationS * 1e-6 && v.max >= p.grid.durationS * (1 - 1e-6))
      s.setTimeView(whole ? null : v)
    },
    getLimits: () => {
      const p = planWindow(activeFrequencies(useFourierStore.getState().composition.components))
      return p ? timeLimits(p) : { lo: 0, hi: 1, minSpan: 1, maxSpan: 1 }
    },
    getPlot: () => ({ left: PAD_X, width: Math.max(1, (wrapRef.current?.clientWidth ?? 1) - 2 * PAD_X) }),
    reducedMotion,
  })

  const pickZoom = (level: number) => {
    if (!view || level === 1) return zoom.animateTo({ min: 0, max: full })
    const half = full / level / 2
    const centre = (view.min + view.max) / 2
    zoom.animateTo({ min: centre - half, max: centre + half })
  }

  // Layout of the canvas: the picture, and under it the magnifier when there is one.
  const magH = band ? Math.round(Math.max(54, box.h * 0.36)) : 0
  const gap = band ? (phone ? 12 : 18) : 0
  const baseY = box.h - AXIS_H - (band ? magH + gap + AXIS_H : 0)
  const plotH = Math.max(10, baseY - PAD_TOP)
  // The legend is hidden on phones (globals.css), and absent with no waves.
  const waveTop = plan && !phone ? Math.min(LEGEND_SPACE, PAD_TOP + plotH / 3) : PAD_TOP
  const sliceW = band && duration > 0 ? Math.max(5, (magDuration / duration) * plotW) : 0
  const sliceX = band && duration > 0 ? PAD_X + ((magStart - view!.min) / duration) * plotW : 0

  useFrameDraw(() => {
    const ctx = prepareCanvas(canvasRef.current, box)
    if (!ctx) return
    const { w } = box
    const mono = canvasMonoFamily()
    const mid = (waveTop + baseY) / 2

    ctx.fillStyle = 'rgba(255,255,255,0.03)'
    ctx.fillRect(PAD_X, PAD_TOP, plotW, plotH)
    ctx.fillStyle = 'rgba(130,247,255,0.22)'
    ctx.fillRect(PAD_X, mid, plotW, 1)

    if (!plan || !view || !drawn) {
      // No waves: the field is zero everywhere.
      ctx.strokeStyle = '#f0f8ff'
      ctx.lineWidth = 2.5
      ctx.shadowColor = '#00d4ff'
      ctx.shadowBlur = 10
      ctx.beginPath()
      ctx.moveTo(PAD_X, mid)
      ctx.lineTo(PAD_X + plotW, mid)
      ctx.stroke()
      ctx.shadowBlur = 0
      return
    }

    const timeAxis = (start: number, span: number, y0: number, y1: number, relative: boolean) => {
      const unit = timeUnit(relative ? span : Math.max(start + span, span))
      ctx.font = `10px ${mono}`
      ctx.textBaseline = 'top'
      for (const t of niceTicks(relative ? 0 : start, relative ? span : start + span, Math.max(2, Math.floor(w / 110)))) {
        const x = PAD_X + ((relative ? t : t - start) / span) * plotW
        ctx.fillStyle = 'rgba(255,255,255,0.06)'
        ctx.fillRect(x, y0, 1, y1 - y0)
        ctx.fillStyle = 'rgba(190,200,228,0.85)'
        ctx.textAlign = x < 30 ? 'left' : x > w - 30 ? 'right' : 'center'
        ctx.fillText(`${relative && t > 0 ? '+' : ''}${Number((t / unit.factor).toPrecision(6))} ${unit.unit}`, x, y1 + 6)
      }
    }

    const picture = (start: number, span: number, y0: number, y1: number, ext: { sum: ColumnExtents; ghost: ColumnExtents | null }) => {
      const m = (y0 + y1) / 2
      const scale = ((y1 - y0) / 2) * 0.9 / range
      // The scale itself: one full-strength wave reaches ±1.
      ctx.font = `10px ${mono}`
      ctx.textAlign = 'right'
      ctx.textBaseline = 'middle'
      for (const v of [range, -range]) {
        const y = m - v * scale
        ctx.fillStyle = 'rgba(255,255,255,0.05)'
        ctx.fillRect(PAD_X, y, plotW, 1)
        ctx.fillStyle = 'rgba(154,163,192,0.7)'
        ctx.fillText(`${v > 0 ? '+' : '−'}${range}`, PAD_X + plotW - 4, y + (v > 0 ? 8 : -8))
      }
      // Each wave on its own. One too fast for this view is a featureless band, so it is
      // left out unless it is the wave being pointed at.
      if (showParts) {
        for (const wv of all) {
          const hot = wv.c.id === hoverId || wv.c.id === selectedId
          if (!hot && (all.length > 8 || plotW / (wv.c.freqHz * span) < READABLE_PX)) continue
          const alpha = (hot ? 1 : hoverId !== null ? 0.16 : 0.62) * (included.includes(wv) ? 1 : 0.35)
          const part = columnExtents([wv.c], 0, start, span, cols)
          shape(ctx, part, PAD_X, stepPx, m, scale, withAlpha(wv.colour, alpha), hot ? 2.2 : 1.3, withAlpha(wv.colour, alpha * 0.16), false)
        }
      }
      // While stepping through the sum: where all the waves together are heading.
      if (ext.ghost) {
        ctx.setLineDash([3, 5])
        shape(ctx, ext.ghost, PAD_X, stepPx, m, scale, 'rgba(240,248,255,0.3)', 1, null, false)
        ctx.setLineDash([])
      }
      if (included.length > 0) {
        shape(ctx, ext.sum, PAD_X, stepPx, m, scale, hoverId !== null ? 'rgba(240,248,255,0.55)' : '#f0f8ff', 2.2, 'rgba(130,247,255,0.2)', hoverId === null)
      }
    }

    timeAxis(view.min, duration, PAD_TOP, baseY, false)
    picture(view.min, duration, waveTop, baseY, drawn.main)

    if (band && drawn.mag) {
      const my0 = baseY + AXIS_H + gap
      const my1 = my0 + magH
      // The slice on the picture, and a funnel down to its magnified view.
      ctx.fillStyle = 'rgba(255,255,255,0.14)'
      ctx.fillRect(sliceX, PAD_TOP, sliceW, plotH)
      ctx.strokeStyle = '#ffffff'
      ctx.lineWidth = 1.5
      ctx.strokeRect(sliceX, PAD_TOP, sliceW, plotH)
      ctx.fillStyle = '#ffffff'
      ctx.beginPath()
      ctx.roundRect(sliceX + sliceW / 2 - 9, PAD_TOP - 5, 18, 10, 5)
      ctx.fill()
      const fg = ctx.createLinearGradient(0, baseY, 0, my0)
      fg.addColorStop(0, 'rgba(255,255,255,0.22)')
      fg.addColorStop(1, 'rgba(255,255,255,0.03)')
      ctx.fillStyle = fg
      ctx.beginPath()
      ctx.moveTo(sliceX, baseY)
      ctx.lineTo(sliceX + sliceW, baseY)
      ctx.lineTo(PAD_X + plotW, my0)
      ctx.lineTo(PAD_X, my0)
      ctx.closePath()
      ctx.fill()
      ctx.fillStyle = 'rgba(255,255,255,0.045)'
      ctx.fillRect(PAD_X, my0, plotW, magH)
      ctx.strokeStyle = 'rgba(255,255,255,0.5)'
      ctx.lineWidth = 1
      ctx.strokeRect(PAD_X + 0.5, my0 + 0.5, plotW - 1, magH - 1)
      ctx.fillStyle = 'rgba(130,247,255,0.2)'
      ctx.fillRect(PAD_X, (my0 + my1) / 2, plotW, 1)
      timeAxis(magStart, magDuration, my0, my1, true)
      picture(magStart, magDuration, my0, my1, drawn.mag)
      ctx.font = `600 10px ${mono}`
      ctx.textAlign = 'left'
      ctx.textBaseline = 'top'
      ctx.fillStyle = '#f0f0ff'
      const stretch = countInWords(duration / magDuration)
      ctx.fillText(
        phone
          ? `MAGNIFIER · ${formatTime(magDuration)} slice · time ×${stretch}`
          : `MAGNIFIER · the ${formatTime(magDuration)} inside the marked slice (at ${formatTime(magStart)}) · time stretched ×${stretch}, same height scale`,
        PAD_X + 6, my0 + 5,
      )
    }

  }, [box, plan, view, drawn, all, included, range, showParts, hoverId, selectedId, band, magH, gap, sliceX, sliceW, magStart, magDuration, phone, stepPx, cols, waveTop, baseY])

  const sliceFraction = (clientX: number) => {
    const r = canvasRef.current?.getBoundingClientRect()
    return r ? (clientX - r.left - PAD_X) / Math.max(1, plotW) : 0
  }

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const role = zoom.pointerDown(e)
    e.currentTarget.setPointerCapture(e.pointerId)
    if (role !== 'primary' || !plan) { drag.current = null; setDragging(false); return }
    const x = e.clientX - e.currentTarget.getBoundingClientRect().left
    if (band && Math.abs(x - (sliceX + sliceW / 2)) <= Math.max(22, sliceW / 2 + 8)) {
      drag.current = { mode: 'slice' }
      setDragging(true)
    } else {
      drag.current = { mode: 'pending', startX: e.clientX, lastX: e.clientX }
    }
  }

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (zoom.pointerMove(e)) { drag.current = null; return }
    const d = drag.current
    if (!d) return
    if (d.mode === 'slice') { useFourierStore.getState().setSliceAt(sliceFraction(e.clientX)); return }
    if (d.mode === 'pending' && Math.abs(e.clientX - d.startX) > CLICK_SLOP) { d.mode = 'pan'; setDragging(true) }
    if (d.mode === 'pan') { zoom.panByPixels(e.clientX - d.lastX); d.lastX = e.clientX }
  }

  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    zoom.pointerUp(e)
    const d = drag.current
    drag.current = null
    setDragging(false)
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
    // A click on the picture puts the magnifier's slice there.
    if (d?.mode === 'pending' && band && e.type === 'pointerup') useFourierStore.getState().setSliceAt(sliceFraction(e.clientX))
  }

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget || e.ctrlKey || e.metaKey || e.altKey || !plan) return
    if (zoom.key(e, { min: 0, max: full })) e.preventDefault()
  }

  const store = useFourierStore.getState
  const step = (count: number) => store().setBuildCount(count >= all.length ? null : Math.max(1, count))
  const fastest = all.reduce<Wave | null>((best, w) => (!best || w.c.freqHz > best.c.freqHz ? w : best), null)
  const unreadable = view ? all.filter(w => plotW / (w.c.freqHz * duration) < READABLE_PX) : []
  const periodsInView = plan ? plan.fHigh * duration : 0
  const preset = presetId ? getPreset(presetId) : undefined

  let caption = ''
  if (!plan || !view) caption = 'Nothing to add up yet. An example is the quickest way to see what the lab does.'
  else if (shown < all.length) caption = `Waves 1 to ${shown} of ${all.length} added. The dotted line is where all ${all.length} are heading. Press ▶ to add the next one.`
  else if (band && presetId === 'am') caption = `The shaded shape is the 1 MHz radio wave: it wiggles ${countInWords(periodsInView)} times across this picture, far too tightly to draw as a line. Its outline swells and shrinks 440 times a second. That slow outline is the sound an AM radio plays.`
  else if (band && preset && unreadable.length === all.length) caption = `${preset.caption} At this size it is too dense to follow: the magnifier shows a short slice up close.`
  else if (band && unreadable.length > 1) caption = `The shaded band is your ${unreadable.length} fastest waves (${formatHz(Math.min(...unreadable.map(w => w.c.freqHz)))} to ${formatHz(fastest!.c.freqHz)}): they wiggle up to ${countInWords(periodsInView)} times across this picture, too tightly to draw as lines. The magnifier shows the wiggles inside the marked slice.`
  else if (band) caption = `The shaded band is the ${formatHz(fastest!.c.freqHz)} wave: it wiggles ${countInWords(periodsInView)} times across this picture, too tightly to draw as a line. The band’s thickness is that wave’s strength; the band’s path is the slower wave carrying it. The magnifier shows the wiggles inside the marked slice.`
  else if (zoomLevel > 1.02) caption = `Zoomed in: ${formatTime(duration)} out of the ${formatTime(full)} pattern. Press 1, or Home, to see the whole pattern again.`
  else if (preset) caption = preset.caption
  else if (all.length === 1) caption = `One wave on its own: a smooth, endless up and down that repeats every ${formatTime(1 / all[0].c.freqHz)}.`
  else caption = `${all.length} waves added together. Thin lines: each wave alone. Bright line: what you get when they all act at once.`

  const terms = included.slice(0, MAX_TERMS_SHOWN).map(({ c }) => {
    const deg = Math.round((c.phaseRad * 180) / Math.PI)
    const phase = deg === 0 ? '' : ` ${deg > 0 ? '+' : '−'} ${Math.abs(deg)}°`
    return `${Number(c.amp.toFixed(3))}·sin(2π·${formatHz(c.freqHz, 7)}·t${phase})`
  })
  const formula =
    `E(t) = ${dc !== 0 ? `${Number(dc.toFixed(3))} + ` : ''}${terms.join(' + ') || '0'}` +
    (included.length > MAX_TERMS_SHOWN ? ` + … (${included.length - MAX_TERMS_SHOWN} more)` : '')

  const summary = !plan || !view
    ? 'Field over time: no waves, a flat line.'
    : `Field over ${formatTime(duration)} of real time: the sum of ${included.length} wave${included.length === 1 ? '' : 's'}` +
      `${band ? `, the fastest drawn as a band and magnified below` : ''}.`

  return (
    <section className="fl-panel fl-sum" aria-labelledby="fl-sum-title">
      <span className="fl-joiner" aria-hidden>▼ added together</span>
      <div className="fl-step-head">
        <span className="fl-badge" aria-hidden>2</span>
        <div className="fl-step-text">
          <h2 id="fl-sum-title">{pro ? 'Time domain' : <><span className="fl-desk-inline">What they add up to</span><span className="fl-phone-inline">Result</span></>}</h2>
        </div>
        {plan && (
          <div className="fl-tools">
            <ZoomPills level={zoomLevel} onPick={pickZoom} what="time" />
            <span className="fl-chip" title="The time axis is real time">
              {pro ? <>T = <b>{formatTime(duration)}</b></> : <><span className="fl-chip-lead">This picture lasts </span><b>{formatTime(duration)}</b><span className="fl-chip-words"> · {timeInWords(duration)}</span></>}
            </span>
          </div>
        )}
      </div>

      <div
        ref={wrapRef}
        className={`fl-cv fl-cv-scope${dragging ? ' dragging' : ''}`}
        tabIndex={plan ? 0 : -1}
        role="group"
        aria-label="Result over time"
        aria-describedby="fl-scope-keys"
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
        />
        {plan && (
          <span className="fl-legend" aria-hidden>
            {pro && <span>E(t), arbitrary units</span>}
            <span><i />all added together</span>
            {showParts && all.length > 1 && all.length <= 8 && <span><i className="thin" />each wave alone</span>}
            {band && <span><i className="band" />too fast to draw as a line</span>}
          </span>
        )}
        {!plan && (
          <div className="fl-scope-msg">
            <p className="big">No waves yet, so the field is a flat line.</p>
            <p>Add a wave on the strip, or start from an example:</p>
            <div className="fl-acts">
              {FOURIER_PRESETS.filter(p => p.id !== 'tone').map(p => (
                <button key={p.id} type="button" className="fl-btn" onClick={() => store().loadPreset(p.id)}>{p.title}</button>
              ))}
            </div>
          </div>
        )}
      </div>
      <p id="fl-scope-keys" className="fl-sr">
        Keyboard: plus and minus zoom the time axis, left and right arrows move along it, Home shows the whole pattern.
      </p>

      {all.length > 1 && (
        <div className="fl-build" role="group" aria-label="Add the waves one by one">
          <span className="fl-build-label">{pro ? 'Partial sum' : <><span className="fl-desk-inline">Add them one by one</span><span className="fl-phone-inline">One by one</span></>}</span>
          <button type="button" className="fl-btn sq" aria-label="One wave fewer" disabled={shown <= 1} onClick={() => step(shown - 1)}>◀</button>
          {all.length <= 12 ? (
            <span className="fl-pips">
              {all.map((w, i) => (
                <button
                  key={w.c.id}
                  type="button"
                  className="fl-pip"
                  aria-label={`Add up waves 1 to ${i + 1}`}
                  aria-pressed={i < shown}
                  style={{ borderColor: w.colour, color: i < shown ? inkOn(w.colour) : w.colour, background: i < shown ? w.colour : 'transparent' }}
                  onClick={() => step(i + 1)}
                >
                  {w.index + 1}
                </button>
              ))}
            </span>
          ) : (
            <input
              type="range" min={1} max={all.length} step={1} value={shown}
              aria-label="How many waves are added up"
              onChange={e => step(Number(e.currentTarget.value))}
            />
          )}
          <button type="button" className="fl-btn sq" aria-label="One wave more" disabled={shown >= all.length} onClick={() => step(shown + 1)}>▶</button>
          <span className="fl-build-status" aria-live="polite">
            {shown >= all.length ? `all ${all.length} waves` : `waves 1–${shown} of ${all.length}`}
          </span>
          {all.length <= 8 && (
            <button type="button" className="fl-btn quiet fl-build-right" aria-pressed={showParts} onClick={() => store().setShowParts(!showParts)}>
              {showParts ? 'Hide single waves' : 'Show single waves'}
            </button>
          )}
        </div>
      )}

      <div className="fl-explain">
        {pro && plan && view ? (
          <>
            <p className="fl-formula" aria-label="Sum formula">{formula}</p>
            <div className="fl-readline">
              <span className="fl-chip">T = <b>{formatTime(duration)}</b></span>
              <span className="fl-chip">fastest: <b>{countInWords(periodsInView)}</b> periods in view</span>
              <span className="fl-chip"><b>{Number(pxPerPeriod.toPrecision(2))}</b> px per period</span>
              {plan.beatHz !== null && <span className="fl-chip">closest pair <b>{formatHz(plan.beatHz)}</b> apart</span>}
              <span className="fl-chip">{band ? <>drawn as <b>min–max per pixel</b></> : <>drawn as a <b>line</b></>}</span>
            </div>
            <p className="fl-note">
              {band
                ? `Each pixel column spans ${Number((1 / pxPerPeriod).toPrecision(2))} periods of ${formatHz(plan.fHigh)}, so the plot shows the minimum and maximum of E(t) per column: the band’s centre is the slow part, its half-height the envelope of the fast part. The magnifier draws the marked slice directly.`
                : preset
                  ? preset.description
                  : 'Sine basis: each term is a·sin(2π·f·t + φ). E(t) is the electric field at one point in space.'}
            </p>
          </>
        ) : (
          <>
            <p className="fl-caption">{caption}</p>
            {plan && <p className="fl-note">E(t) is the electric field at one point in space. {REGIME_NOTE[detectionRegime(plan.fHigh)]}</p>}
          </>
        )}
      </div>
    </section>
  )
}
