'use client'
// One-click examples. Each tile shows the real result of its waves, drawn with the same
// min-max function as the scope, and one line of what you will see.
import { useRef, useState } from 'react'
import { useFourierStore } from '@/store/fourierStore'
import { FOURIER_PRESETS, type FourierPreset } from '@/lib/fourier/presets'
import { activeFrequencies, planWindow } from '@/lib/fourier/timeScale'
import { columnExtents, extentsPeak } from '@/lib/fourier/envelope'
import { prepareCanvas, useElementBox, useFrameDraw } from './canvas'

function Thumb({ preset }: { preset: FourierPreset }) {
  const wrapRef = useRef<HTMLSpanElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const box = useElementBox(wrapRef)

  useFrameDraw(() => {
    const ctx = prepareCanvas(canvasRef.current, box)
    if (!ctx) return
    const { components } = preset.build()
    const plan = planWindow(activeFrequencies(components))
    if (!plan) return
    const cols = Math.max(8, Math.floor(box.w - 6))
    // White light is noise at any length: a third of the pattern reads better this small.
    const duration = plan.grid.durationS * (preset.id === 'white-light' ? 0.35 : 1)
    const ext = columnExtents(components, 0, 0, duration, cols)
    const mid = box.h / 2
    const scale = (box.h / 2 - 4) / (extentsPeak(ext) || 1)
    ctx.beginPath()
    for (let c = 0; c < cols; c++) ctx[c ? 'lineTo' : 'moveTo'](3 + c + 0.5, mid - ext.hi[c] * scale)
    for (let c = cols - 1; c >= 0; c--) ctx.lineTo(3 + c + 0.5, mid - ext.lo[c] * scale)
    ctx.closePath()
    ctx.fillStyle = 'rgba(130,247,255,0.3)'
    ctx.fill()
    ctx.strokeStyle = '#82f7ff'
    ctx.lineWidth = 1.4
    ctx.lineJoin = 'round'
    ctx.stroke()
  }, [box, preset])

  return (
    <span ref={wrapRef} className="fl-ex-thumb" aria-hidden>
      <canvas ref={canvasRef} />
    </span>
  )
}

const IDLE = 'Each one loads a ready-made set of waves.'

export function ExampleTiles({ onLoad }: { onLoad?: () => void }) {
  const presetId = useFourierStore(s => s.presetId)
  const [hovered, setHovered] = useState<string | null>(null)
  const shown = FOURIER_PRESETS.find(p => p.id === (hovered ?? presetId))

  return (
    <section className="fl-panel fl-examples" aria-labelledby="fl-examples-title">
      <h2 id="fl-examples-title" className="fl-label">Start from an example</h2>
      <div className="fl-ex-row">
        {FOURIER_PRESETS.map(p => (
          <button
            key={p.id}
            type="button"
            className={`fl-ex${presetId === p.id ? ' on' : ''}`}
            aria-pressed={presetId === p.id}
            title={p.teaser}
            onClick={() => { useFourierStore.getState().loadPreset(p.id); onLoad?.() }}
            onPointerEnter={() => setHovered(p.id)}
            onPointerLeave={() => setHovered(null)}
          >
            <Thumb preset={p} />
            <span className="fl-ex-text">
              <strong>{p.title}</strong>
              <span className="fl-ex-teaser">{p.teaser}</span>
            </span>
          </button>
        ))}
      </div>
      <p className="fl-ex-hint">{shown ? shown.teaser : IDLE}</p>
    </section>
  )
}
