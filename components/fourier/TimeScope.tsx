'use client'
// E(t): the sum of the waves over a real time window. The axis is real time; only the
// sweep line's playback is slowed, and the label below always says by how much.
import { useMemo, useRef } from 'react'
import { useFourierStore } from '@/store/fourierStore'
import { synthesize } from '@/lib/fourier/synth'
import { formatHz, niceTicks } from '@/lib/fourier/axis'
import { REGIME_NOTE, detectionRegime } from '@/lib/fourier/emContext'
import {
  MAX_SPAN_CYCLES, PLAYBACK_SECONDS,
  formatFactorWords, formatScientific, formatTime, timeUnit, type WindowPlan,
} from '@/lib/fourier/timeScale'
import { canvasFontFamily } from '@/lib/pixi/canvasFont'
import { prepareCanvas, useElementBox, useFrameDraw, usePrefersReducedMotion } from './canvas'

const PAD_X = 8
const PAD_TOP = 10
const AXIS_H = 22

export function TimeScope({ plan, pro }: { plan: WindowPlan | null; pro: boolean }) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const box = useElementBox(wrapRef)
  const components = useFourierStore(s => s.composition.components)
  const dc = useFourierStore(s => s.composition.dc)
  const presetId = useFourierStore(s => s.presetId)
  const reducedMotion = usePrefersReducedMotion()

  const drawable = plan !== null && !plan.tooWide
  const samples = useMemo(
    () => (plan && !plan.tooWide ? synthesize(components, dc, plan.grid) : null),
    [components, dc, plan],
  )

  useFrameDraw(() => {
    const ctx = prepareCanvas(canvasRef.current, box)
    if (!ctx) return
    const { w, h } = box
    const plotW = w - 2 * PAD_X
    const baseY = h - AXIS_H
    const plotH = baseY - PAD_TOP
    const midY = PAD_TOP + plotH / 2

    ctx.fillStyle = 'rgba(255,255,255,0.03)'
    ctx.fillRect(PAD_X, PAD_TOP, plotW, plotH)
    if (!plan || !samples) return
    ctx.fillStyle = 'rgba(130,247,255,0.25)'
    ctx.fillRect(PAD_X, midY, plotW, 1)
    ctx.font = `10px ${canvasFontFamily()}`

    // Real-time axis.
    const T = plan.grid.durationS
    const unit = timeUnit(T)
    ctx.textBaseline = 'top'
    for (const t of niceTicks(0, T, Math.max(2, Math.floor(w / 95)))) {
      const x = PAD_X + (t / T) * plotW
      ctx.fillStyle = 'rgba(255,255,255,0.07)'
      ctx.fillRect(x, PAD_TOP, 1, plotH)
      ctx.fillStyle = 'rgba(200,210,235,0.8)'
      ctx.textAlign = x < 30 ? 'left' : x > w - 30 ? 'right' : 'center'
      ctx.fillText(`${Number((t / unit.factor).toPrecision(6))} ${unit.unit}`, x, baseY + 6)
    }

    // Curve, scaled to its own peak. Min/max per pixel column keeps the exact envelope
    // however many samples fall in one column.
    let peak = 0
    for (let i = 0; i < samples.length; i++) peak = Math.max(peak, Math.abs(samples[i]))
    const scale = peak > 0 ? (plotH / 2) * 0.9 / peak : 0
    const n = samples.length
    const cols = Math.max(1, Math.floor(plotW))
    ctx.strokeStyle = '#82f7ff'
    ctx.lineWidth = 1.5
    ctx.lineJoin = 'round'
    ctx.beginPath()
    if (n <= cols * 2) {
      for (let i = 0; i < n; i++) {
        const x = PAD_X + (i / (n - 1)) * plotW
        const y = midY - samples[i] * scale
        if (i === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
    } else {
      for (let c = 0; c < cols; c++) {
        const i0 = Math.floor((c / cols) * n)
        const i1 = Math.max(i0 + 1, Math.floor(((c + 1) / cols) * n))
        let lo = Infinity
        let hi = -Infinity
        for (let i = i0; i < i1; i++) {
          if (samples[i] < lo) lo = samples[i]
          if (samples[i] > hi) hi = samples[i]
        }
        const x = PAD_X + c + 0.5
        if (c === 0) ctx.moveTo(x, midY - samples[i0] * scale)
        ctx.lineTo(x, midY - hi * scale)
        ctx.lineTo(x, midY - lo * scale)
      }
    }
    ctx.stroke()

    ctx.fillStyle = 'rgba(200,210,235,0.7)'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    ctx.fillText('E(t), arbitrary units', PAD_X + 4, PAD_TOP + 3)
  }, [box, samples, plan])

  const T = plan?.grid.durationS ?? 0
  const slowed = plan ? plan.slowMotion >= 1 : true
  const factor = plan ? (slowed ? plan.slowMotion : 1 / plan.slowMotion) : 1
  const factorText = pro ? `${formatScientific(factor)} times` : `${formatFactorWords(factor)} times`

  return (
    <section className="fourier-panel fourier-scope" aria-labelledby="fourier-scope-title">
      <div className="fourier-panel-head">
        <h2 id="fourier-scope-title" className="fourier-panel-title">Field over time</h2>
        {drawable && <span className="fourier-panel-meta">Window {formatTime(T)} (real time)</span>}
      </div>
      <div ref={wrapRef} className="fourier-scope-canvas">
        <canvas
          ref={canvasRef}
          role="img"
          aria-label={
            drawable
              ? `Electric field over ${formatTime(T)} of real time, the sum of ${components.filter(c => c.enabled && c.amp > 0).length} waves.`
              : 'Field over time: nothing drawn.'
          }
        />
        {drawable && !reducedMotion && (
          <div
            className="fourier-scope-sweep"
            aria-hidden
            style={{ animationDuration: `${PLAYBACK_SECONDS}s` }}
          />
        )}
        {!plan && (
          <p className="fourier-scope-message">No wave is switched on. Tap the spectrum to add one.</p>
        )}
        {plan?.tooWide && (
          <p className="fourier-scope-message" role="status">
            These waves are too far apart to draw together. Over the time it takes the slowest to
            show its shape, the fastest would repeat about {formatScientific(plan.spanCycles)} times:
            one would look like a flat line, the other like a solid block. Switch some off or move
            them closer.
            {pro && ` (A window can hold at most ${MAX_SPAN_CYCLES} periods of the fastest wave at 8 samples per period; ${formatHz(plan.fLow)} to ${formatHz(plan.fHigh)} needs ${formatScientific(plan.spanCycles)}.)`}
          </p>
        )}
      </div>
      {plan && (
        <p className="fourier-slowmo" aria-live="polite">
          {plan.tooWide
            ? `No playback: nothing is drawn. The slowest wave alone would need a ${formatTime(T)} window, and the fastest cannot be sampled across it.`
            : !reducedMotion
            ? `Slow motion: the sweep line crosses the ${formatTime(T)} window in ${PLAYBACK_SECONDS} s, so time is ${slowed ? 'slowed' : 'sped up'} ${factorText}.`
            : `Real time shown: ${formatTime(T)}. A ${PLAYBACK_SECONDS} s playback would be ${slowed ? 'slowed' : 'sped up'} ${factorText}${reducedMotion ? '; it is off because your system asks for reduced motion' : ''}.`}
        </p>
      )}
      {plan && (
        <p className="fourier-hint">
          E(t) is the electric field at one point in space. {REGIME_NOTE[detectionRegime(plan.fHigh)]}
          {presetId === 'white-light' &&
            ' This is a sample: real white light holds countless colours with random phases.'}
        </p>
      )}
    </section>
  )
}
