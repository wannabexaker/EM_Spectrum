'use client'
// The waves as a mixer: one short row per wave (number, frequency, name, strength, on/off).
// Only the selected row opens its controls. This list is also the keyboard surface: every
// action on the canvases can be done here.
import { useState } from 'react'
import Link from 'next/link'
import { IconButton } from '@/components/ui/IconButton'
import { useFourierStore, SIMPLE_MODE_LIMIT } from '@/store/fourierStore'
import { MAX_COMPONENTS } from '@/lib/fourier/urlState'
import { formatHz, niceStep, parseFrequency } from '@/lib/fourier/axis'
import { inkOn, plainName, shortBandName } from '@/lib/fourier/emContext'
import { freeFrequency } from '@/lib/fourier/view'
import { formatWavelength, freqToWavelength } from '@/lib/zoom/logMapper'
import type { FourierComponent } from '@/types/fourier'

/** Rows shown before "Show all" when a set is long. */
const FOLD_AT = 8
const FOLDED_ROWS = 6
/** Zoom of the spectrum map when a wave is opened there. */
const MAP_ZOOM = 8

const degrees = (rad: number) => Math.round((rad * 180) / Math.PI)

/** The spectrum map centred on a frequency, in its own link format (lib/deeplink/urlState.ts). */
function mapLink(freqHz: number): string {
  const params = new URLSearchParams({ f: freqHz.toExponential(3), z: MAP_ZOOM.toFixed(2) })
  return `/spectrum/?${params.toString()}`
}

function FrequencyField({ c, number }: { c: FourierComponent; number: number }) {
  const [invalid, setInvalid] = useState(false)
  const update = (freqHz: number) => useFourierStore.getState().updateComponent(c.id, { freqHz })
  const commit = (input: HTMLInputElement) => {
    const hz = parseFrequency(input.value)
    if (hz === null) {
      setInvalid(true)
      input.value = formatHz(c.freqHz, 7)
      return
    }
    input.value = formatHz(hz, 7)
    // Leaving the field without a new value keeps the message where it is: removing it on
    // blur would shift the buttons below just as one of them is being clicked.
    if (Math.abs(hz - c.freqHz) <= c.freqHz * 1e-9) return
    setInvalid(false)
    update(hz)
  }
  const nudge = (direction: 1 | -1) => {
    const band = useFourierStore.getState().composition.workBand
    const step = niceStep((band.maxHz - band.minHz) / 400)
    update(Math.max(step, c.freqHz + direction * step))
  }
  return (
    <div className="fl-field">
      <span id={`fl-f-${c.id}`}>Frequency</span>
      <span className="fl-freq">
        <button type="button" className="fl-btn sq" aria-label={`Lower the frequency of wave ${number}`} onClick={() => nudge(-1)}>−</button>
        <input
          // Re-mount when the strip or the buttons move the wave, so the field shows the new value.
          key={c.freqHz}
          type="text"
          inputMode="decimal"
          defaultValue={formatHz(c.freqHz, 7)}
          aria-labelledby={`fl-f-${c.id}`}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? `fl-f-error-${c.id}` : undefined}
          title='A number with an optional unit: "100 MHz", "530 THz", "5e14"'
          onBlur={e => commit(e.currentTarget)}
          onKeyDown={e => { if (e.key === 'Enter') commit(e.currentTarget) }}
        />
        <button type="button" className="fl-btn sq" aria-label={`Raise the frequency of wave ${number}`} onClick={() => nudge(1)}>+</button>
      </span>
      {invalid && <span id={`fl-f-error-${c.id}`} className="fl-field-error" role="alert">Not a frequency. Try “100 MHz” or “5e14”.</span>}
    </div>
  )
}

function Editor({ c, number, pro }: { c: FourierComponent; number: number; pro: boolean }) {
  const store = useFourierStore.getState
  return (
    <div className="fl-editor">
      <FrequencyField c={c} number={number} />
      <label className="fl-field">
        <span>{pro ? 'Amplitude' : 'Strength'}</span>
        <input
          type="range" min={0} max={1} step={0.01} value={c.amp}
          aria-label={`${pro ? 'Amplitude' : 'Strength'} of wave ${number}`}
          onChange={e => store().updateComponent(c.id, { amp: Number(e.currentTarget.value) })}
        />
        <output>{pro ? c.amp.toFixed(2) : `${Math.round(c.amp * 100)}%`}</output>
      </label>
      {pro && (
        <label className="fl-field">
          <span>Phase</span>
          <input
            type="range" min={-180} max={180} step={1} value={degrees(c.phaseRad)}
            aria-label={`Phase of wave ${number}, degrees`}
            onChange={e => store().updateComponent(c.id, { phaseRad: (Number(e.currentTarget.value) * Math.PI) / 180 })}
          />
          <output>{degrees(c.phaseRad)}°</output>
        </label>
      )}
      <div className="fl-editor-foot">
        <Link href={mapLink(c.freqHz)} className="fl-map-link">
          See {formatHz(c.freqHz)} on the spectrum map ↗
        </Link>
        <IconButton
          icon="trash"
          label={`Remove wave ${number}`}
          tip="Remove this wave"
          className="fl-remove"
          onClick={() => store().removeComponent(c.id)}
        />
      </div>
    </div>
  )
}

interface Props {
  pro: boolean
  /** One colour per wave, same order as the composition. */
  colours: string[]
  /** The visitor added a wave. */
  onAdd: () => void
}

export function WaveList({ pro, colours, onAdd }: Props) {
  const components = useFourierStore(s => s.composition.components)
  const dc = useFourierStore(s => s.composition.dc)
  const selectedId = useFourierStore(s => s.selectedId)
  const hoverId = useFourierStore(s => s.hoverId)
  const limitHit = useFourierStore(s => s.limitHit)
  const [showAll, setShowAll] = useState(false)
  const store = useFourierStore.getState
  const limit = pro ? MAX_COMPONENTS : SIMPLE_MODE_LIMIT
  const full = components.length >= limit

  const add = () => {
    const { composition } = store()
    if (store().addComponent(freeFrequency(composition.components, composition.workBand), 0.5, limit)) onAdd()
  }

  const base = components.length ? Math.min(...components.map(c => c.freqHz)) : 0
  const baseNumber = components.findIndex(c => c.freqHz === base) + 1
  const harmonic = components.length >= 3 && components.every(c => Math.abs(c.freqHz / base - Math.round(c.freqHz / base)) < 1e-6)
  const folded = components.length > FOLD_AT && !showAll
  const rest = components.slice(FOLDED_ROWS)
  const onCount = components.filter(c => c.enabled).length

  return (
    <section className="fl-panel fl-list" aria-labelledby="fl-list-title">
      <div className="fl-side-head">
        <h2 id="fl-list-title">Your waves</h2>
        <span className="fl-count" aria-label={`${components.length} waves`}>{components.length}</span>
        <button type="button" className="fl-btn primary" onClick={add} disabled={full && pro}>+ Add wave</button>
      </div>
      {limitHit && (
        <p className="fl-notice" role="status">
          {pro
            ? `The lab holds up to ${MAX_COMPONENTS} waves.`
            : `Educational mode holds up to ${SIMPLE_MODE_LIMIT} waves you add. Switch to Professional for up to ${MAX_COMPONENTS}.`}
        </p>
      )}
      {components.length > 0 && (
        <div className="fl-cols" aria-hidden>
          <span>#</span>
          <span>{pro ? 'f · band · λ' : 'wave'}</span>
          <span>{pro ? 'A · φ' : 'strength'}</span>
          <span>on</span>
        </div>
      )}

      <div className="fl-scroll">
        {components.length === 0 ? (
          <p className="fl-empty-list">No waves yet.<br />Add one on the strip, or press <b>+ Add wave</b>.</p>
        ) : (
          <ul className={`fl-rows${hoverId !== null ? ' dim' : ''}`}>
            {components.map((c, i) => {
              if (folded && i >= FOLDED_ROWS && c.id !== selectedId) return null
              const selected = c.id === selectedId
              const multiple = Math.round(c.freqHz / base)
              const relation = harmonic ? (multiple === 1 ? 'base · ' : `${multiple}× wave ${baseNumber} · `) : ''
              const name = pro ? shortBandName(c.freqHz) : plainName(c.freqHz)
              const wavelength = formatWavelength(freqToWavelength(c.freqHz))
              return (
                <li
                  key={c.id}
                  className={`fl-row${selected ? ' sel' : ''}${c.id === hoverId ? ' hot' : ''}${c.enabled ? '' : ' off'}`}
                  style={{ '--row-c': colours[i], '--row-ink': inkOn(colours[i] ?? '#00d4ff') } as React.CSSProperties}
                  onPointerEnter={e => { if (e.pointerType === 'mouse') store().setHover(c.id) }}
                  onPointerLeave={() => store().setHover(null)}
                >
                  <div className="fl-row-line">
                    <button
                      type="button"
                      className="fl-row-main"
                      aria-expanded={selected}
                      aria-label={`Wave ${i + 1}, ${formatHz(c.freqHz, 7)}, ${name}, ${pro ? `amplitude ${c.amp.toFixed(2)}` : `strength ${Math.round(c.amp * 100)} percent`}`}
                      onClick={() => store().select(selected ? null : c.id)}
                    >
                      <span className="fl-dot">{i + 1}</span>
                      <span className="fl-row-text">
                        <span className="fl-row-f">{formatHz(c.freqHz, 7)}</span>
                        <span className="fl-row-n">{relation}{name} · {pro ? 'λ ' : ''}{wavelength}</span>
                      </span>
                      {pro ? (
                        <span className="fl-meter">{Number(c.amp.toFixed(2))} · {degrees(c.phaseRad)}°</span>
                      ) : (
                        <span className="fl-meter">
                          <i><b style={{ width: `${c.amp * 100}%` }} /></i>
                          <span>{Math.round(c.amp * 100)}%</span>
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      className="fl-switch"
                      role="switch"
                      aria-checked={c.enabled}
                      aria-label={`Wave ${i + 1} on`}
                      onClick={() => store().updateComponent(c.id, { enabled: !c.enabled })}
                    >
                      <i />
                    </button>
                  </div>
                  {selected && <Editor c={c} number={i + 1} pro={pro} />}
                </li>
              )
            })}
          </ul>
        )}

        {components.length > FOLD_AT && (
          <button type="button" className="fl-btn fl-fold" aria-expanded={showAll} onClick={() => setShowAll(v => !v)}>
            {showAll ? (
              <><span>Showing all {components.length}</span><span>Show fewer ▴</span></>
            ) : (
              <><span>+ <b>{rest.length} more</b> · {formatHz(rest[0].freqHz)} – {formatHz(rest[rest.length - 1].freqHz)}</span><span>Show all {components.length} ▾</span></>
            )}
          </button>
        )}
        {components.length > 1 && (
          <div className="fl-side-foot">
            <button type="button" className="fl-btn quiet" disabled={onCount === components.length} onClick={() => store().enableAll()}>Switch all on</button>
            <button type="button" className="fl-btn quiet" onClick={() => store().removeAll()}>Clear all</button>
          </div>
        )}
      </div>

      {pro && (
        <div className="fl-pro-box">
          <h3 className="fl-label">Signal</h3>
          <label className="fl-field">
            <span>DC offset</span>
            <input
              type="range" min={-1} max={1} step={0.01} value={dc}
              aria-label="DC offset"
              onChange={e => store().setDc(Number(e.currentTarget.value))}
            />
            <output>{dc.toFixed(2)}</output>
          </label>
          <dl className="fl-dl">
            <dt>Basis</dt><dd>a·sin(2πft + φ)</dd>
            <dt>Terms on</dt><dd>{onCount} of {components.length}</dd>
            <dt>f range</dt>
            <dd>{components.length ? `${formatHz(base)} – ${formatHz(Math.max(...components.map(c => c.freqHz)))}` : '–'}</dd>
          </dl>
        </div>
      )}
    </section>
  )
}
