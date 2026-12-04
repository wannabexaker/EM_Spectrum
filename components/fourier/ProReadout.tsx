'use client'
// Professional mode: DC offset, the exact sum with the current numbers, and how the
// window is sampled.
import { useFourierStore } from '@/store/fourierStore'
import { formatHz } from '@/lib/fourier/axis'
import { MAX_SPAN_CYCLES, SAMPLES_PER_PERIOD, formatScientific, formatTime, type WindowPlan } from '@/lib/fourier/timeScale'

const SHOWN_TERMS = 8

export function ProReadout({ plan }: { plan: WindowPlan | null }) {
  const components = useFourierStore(s => s.composition.components)
  const dc = useFourierStore(s => s.composition.dc)
  const active = components.filter(c => c.enabled && c.amp > 0)

  const terms = active.slice(0, SHOWN_TERMS).map(c => {
    const deg = Math.round((c.phaseRad * 180) / Math.PI)
    const phase = deg === 0 ? '' : ` ${deg > 0 ? '+' : '−'} ${Math.abs(deg)}°`
    return `${Number(c.amp.toFixed(3))}·sin(2π·${formatHz(c.freqHz)}·t${phase})`
  })
  const rest = active.length - SHOWN_TERMS
  const formula =
    `E(t) = ${dc !== 0 ? `${Number(dc.toFixed(3))} + ` : ''}${terms.join(' + ') || '0'}` +
    (rest > 0 ? ` + … (${rest} more)` : '')

  return (
    <section className="fourier-panel fourier-pro" aria-labelledby="fourier-pro-title">
      <div className="fourier-panel-head">
        <h2 id="fourier-pro-title" className="fourier-panel-title">Professional</h2>
      </div>
      <label className="fourier-range">
        <span>DC offset {dc.toFixed(2)}</span>
        <input
          type="range" min={-1} max={1} step={0.01} value={dc}
          aria-label="DC offset"
          onChange={e => useFourierStore.getState().setDc(Number(e.currentTarget.value))}
        />
      </label>
      <p className="fourier-formula" aria-label="Sum formula">{formula}</p>
      <p className="fourier-hint">
        Sine basis, so the square wave reads as (4/π)·Σ sin(2π·n·f·t)/n for odd n; the lab leaves out
        the common 4/π so the strongest term stays at 1.
      </p>
      {plan?.tooWide && (
        <p className="fourier-notice">
          Not sampled: one window would hold {formatScientific(plan.spanCycles)} periods of the fastest wave
          (at most {MAX_SPAN_CYCLES} at {SAMPLES_PER_PERIOD} samples per period), so there are no sampling or
          playback numbers to show.
        </p>
      )}
      {plan && !plan.tooWide && (
        <dl className="fourier-readouts">
          <dt>Window T</dt><dd>{formatTime(plan.grid.durationS)}</dd>
          <dt>Samples N</dt><dd>{plan.grid.n}</dd>
          <dt>Sample rate fs</dt><dd>{formatHz(plan.grid.fs)}</dd>
          <dt>Nyquist fs/2</dt><dd>{formatHz(plan.grid.fs / 2)}</dd>
          <dt>Δf = 1/T</dt><dd>{formatHz(1 / plan.grid.durationS)}</dd>
          <dt>Samples per fastest period</dt>
          <dd>{(plan.grid.n / plan.spanCycles).toFixed(1)} (min {SAMPLES_PER_PERIOD})</dd>
          {plan.beatHz !== null && (<><dt>Slowest beat</dt><dd>{formatHz(plan.beatHz)}</dd></>)}
          <dt>Playback</dt>
          <dd>
            {plan.slowMotion >= 1
              ? `slowed ${formatScientific(plan.slowMotion)}×`
              : `sped up ${formatScientific(1 / plan.slowMotion)}×`}
          </dd>
        </dl>
      )}
    </section>
  )
}
