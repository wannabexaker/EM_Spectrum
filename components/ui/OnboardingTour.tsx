'use client'

import { useCallback, useEffect, useState } from 'react'
import { Icon } from './Icon'
import { Tooltip } from './Tooltip'

const STORAGE_KEY = 'em-spectrum:onboarded:v1'
const OPEN_EVENT = 'em-spectrum:open-tour'

/** Shows the guide again ("How it works" in the header). */
export function openTour(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(OPEN_EVENT))
}

interface Step {
  title: string
  body: string
  /** Extra lines under the body: the keys and gestures. */
  list?: Array<[string, string]>
}

const STEPS: Step[] = [
  {
    title: 'One axis, 40 decades',
    body: 'Every oscillation in the universe on a single logarithmic scale — 40 decades, from 10⁻¹⁴ Hz (Milankovitch climate cycles sit near this end) to 10²⁶ Hz. The bottom lane holds non-EM waves: sound, seismic, mechanical.',
  },
  {
    title: 'Navigate',
    body: 'Scroll to zoom, drag to pan. Click a coloured lane button (top-right) or press number keys to jump straight to Radio, Visible, X-ray and the rest.',
  },
  {
    title: 'Explore the stories',
    body: 'Click the glowing pins for 130 verified stories — pulsars, whale song, MRI, firefly light. Each shows its discoverer, linked sources, and a colour-coded scientific-confidence badge.',
  },
  {
    title: 'Filter the atlas',
    body: 'The filter button in the bar under the header filters pins by domain (animals, technology, astronomy…) and by rigour — hide everything that is not scientifically verified with one click.',
  },
  {
    title: 'Keys and gestures',
    body: 'Everything the pointer does, and a few shortcuts.',
    list: [
      ['Wheel / pinch', 'Zoom around the pointer. Right-drag for fine zoom.'],
      ['Drag', 'Pan across the decades.'],
      ['Arrow keys', 'Left and right move inside a lane; up and down change lane.'],
      ['Shift + arrows', 'Jump between nearby points and across lanes.'],
      ['Click / tap', 'Open a band, a pin or a technology.'],
      ['Ctrl / Cmd + K', 'Search bands, technologies and stories.'],
      ['Lane buttons', 'Click one on the right to go to that lane; right-click for its frequencies.'],
    ],
  },
]

export function OnboardingTour() {
  const [visible, setVisible] = useState(false)
  const [step, setStep] = useState(0)

  const dismiss = useCallback(() => {
    try { window.localStorage.setItem(STORAGE_KEY, 'true') } catch { /* ignore */ }
    setVisible(false)
  }, [])

  useEffect(() => {
    let onboarded = false
    try { onboarded = window.localStorage.getItem(STORAGE_KEY) === 'true' } catch { /* treat as first visit */ }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time sync of client-only localStorage on mount (SSR-safe; the intended use of an effect)
    if (!onboarded) setVisible(true)
  }, [])

  // "How it works" brings the guide back, from its first step.
  useEffect(() => {
    const onOpen = () => { setStep(0); setVisible(true) }
    window.addEventListener(OPEN_EVENT, onOpen)
    return () => window.removeEventListener(OPEN_EVENT, onOpen)
  }, [])

  useEffect(() => {
    if (!visible) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') dismiss()
      else if (e.key === 'ArrowRight') setStep(s => Math.min(s + 1, STEPS.length - 1))
      else if (e.key === 'ArrowLeft') setStep(s => Math.max(s - 1, 0))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [visible, dismiss])

  if (!visible) return null

  const s = STEPS[step]
  const last = step === STEPS.length - 1

  return (
    <div className="onboard-overlay" role="dialog" aria-modal="true" aria-label="How it works">
      <div className="onboard-card">
        <Tooltip text="Close the guide" className="onboard-skip-tip">
          <button className="onboard-skip" onClick={dismiss} aria-label="Close the guide">
            <Icon name="close" size={18} />
          </button>
        </Tooltip>
        <div className="onboard-step" aria-hidden="true">{step + 1}</div>
        <h2 className="onboard-title">{s.title}</h2>
        <p className="onboard-body">{s.body}</p>
        {s.list && (
          <dl className="onboard-keys">
            {s.list.map(([key, what]) => (
              <div key={key}><dt>{key}</dt><dd>{what}</dd></div>
            ))}
          </dl>
        )}

        <div className="onboard-dots" aria-hidden="true">
          {STEPS.map((_, i) => (
            <span key={i} className={`onboard-dot ${i === step ? 'active' : ''}`} />
          ))}
        </div>

        <div className="onboard-actions">
          {step > 0 && (
            <button className="onboard-btn ghost" onClick={() => setStep(n => n - 1)}>Back</button>
          )}
          <button
            className="onboard-btn primary"
            onClick={() => (last ? dismiss() : setStep(n => n + 1))}
          >
            {last ? 'Start exploring' : 'Next'}
          </button>
        </div>
      </div>
    </div>
  )
}
