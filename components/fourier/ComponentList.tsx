'use client'
// The accessible control surface: every action on the canvases can be done here by
// keyboard. One row per wave.
import { useState } from 'react'
import { useFourierStore, SIMPLE_MODE_LIMIT } from '@/store/fourierStore'
import { MAX_COMPONENTS } from '@/lib/fourier/urlState'
import { formatHz, parseFrequency } from '@/lib/fourier/axis'
import { bandAt, colourFor } from '@/lib/fourier/emContext'
import { formatWavelength, freqToWavelength } from '@/lib/zoom/logMapper'
import type { FourierComponent } from '@/types/fourier'

function FrequencyInput({ c }: { c: FourierComponent }) {
  const [invalid, setInvalid] = useState(false)
  const commit = (input: HTMLInputElement) => {
    const hz = parseFrequency(input.value)
    if (hz === null) {
      setInvalid(true)
      input.value = formatHz(c.freqHz, 6)
      return
    }
    setInvalid(false)
    useFourierStore.getState().updateComponent(c.id, { freqHz: hz })
    input.value = formatHz(hz, 6)
  }
  return (
    <input
      // Re-mount when the strip moves the wave, so the field shows the new value.
      key={c.freqHz}
      className="fourier-input"
      type="text"
      inputMode="decimal"
      defaultValue={formatHz(c.freqHz, 6)}
      aria-label={`Frequency of wave ${c.id.slice(1)}`}
      aria-invalid={invalid || undefined}
      title='A number with an optional unit: "100 MHz", "530 THz", "5e14"'
      onBlur={e => commit(e.currentTarget)}
      onKeyDown={e => { if (e.key === 'Enter') commit(e.currentTarget) }}
    />
  )
}

function Row({ c, pro, selected }: { c: FourierComponent; pro: boolean; selected: boolean }) {
  const store = useFourierStore.getState
  const band = bandAt(c.freqHz)
  const label = formatHz(c.freqHz)
  return (
    <li
      className={`fourier-row${selected ? ' selected' : ''}${c.enabled ? '' : ' off'}`}
      onFocusCapture={() => store().select(c.id)}
      onPointerDown={() => store().select(c.id)}
    >
      <div className="fourier-row-head">
        <span className="fourier-swatch" style={{ background: colourFor(c.freqHz) }} aria-hidden />
        <span className="fourier-row-band">
          {band ? band.label : 'Between named bands'} · λ {formatWavelength(freqToWavelength(c.freqHz))}
        </span>
      </div>
      <div className="fourier-row-controls">
        <FrequencyInput c={c} />
        <label className="fourier-range">
          <span>Strength {c.amp.toFixed(2)}</span>
          <input
            type="range" min={0} max={1} step={0.01} value={c.amp}
            aria-label={`Strength of the wave at ${label}`}
            onChange={e => store().updateComponent(c.id, { amp: Number(e.currentTarget.value) })}
          />
        </label>
        {pro && (
          <label className="fourier-range">
            <span>Phase {Math.round((c.phaseRad * 180) / Math.PI)}°</span>
            <input
              type="range" min={-180} max={180} step={1} value={Math.round((c.phaseRad * 180) / Math.PI)}
              aria-label={`Phase of the wave at ${label}, degrees`}
              onChange={e => store().updateComponent(c.id, { phaseRad: (Number(e.currentTarget.value) * Math.PI) / 180 })}
            />
          </label>
        )}
        <button
          type="button"
          className="fourier-btn"
          aria-pressed={c.enabled}
          aria-label={`${c.enabled ? 'Switch off' : 'Switch on'} the wave at ${label}`}
          onClick={() => store().updateComponent(c.id, { enabled: !c.enabled })}
        >
          {c.enabled ? 'On' : 'Off'}
        </button>
        <button
          type="button"
          className="fourier-btn fourier-btn-remove"
          aria-label={`Remove the wave at ${label}`}
          onClick={() => store().removeComponent(c.id)}
        >
          ✕
        </button>
      </div>
    </li>
  )
}

export function ComponentList({ pro }: { pro: boolean }) {
  const components = useFourierStore(s => s.composition.components)
  const workBand = useFourierStore(s => s.composition.workBand)
  const selectedId = useFourierStore(s => s.selectedId)
  const limit = pro ? MAX_COMPONENTS : SIMPLE_MODE_LIMIT
  const full = components.length >= limit

  const add = () => {
    const mid = (workBand.minHz + workBand.maxHz) / 2
    useFourierStore.getState().addComponent(Number(mid.toPrecision(3)), 0.5, limit)
  }

  return (
    <section className="fourier-panel fourier-list" aria-labelledby="fourier-list-title">
      <div className="fourier-panel-head">
        <h2 id="fourier-list-title" className="fourier-panel-title">Waves ({components.length})</h2>
        <button type="button" className="fourier-btn" onClick={add} disabled={full}>
          Add wave
        </button>
      </div>
      {full && !pro && (
        <p className="fourier-notice">
          Educational mode holds up to {SIMPLE_MODE_LIMIT} waves you add. Switch to Professional for up to {MAX_COMPONENTS}.
        </p>
      )}
      {components.length === 0 ? (
        <p className="fourier-hint">No waves yet. Tap the spectrum, pick an example, or press Add wave.</p>
      ) : (
        <ul className="fourier-rows">
          {components.map(c => (
            <Row key={c.id} c={c} pro={pro} selected={c.id === selectedId} />
          ))}
        </ul>
      )}
    </section>
  )
}
