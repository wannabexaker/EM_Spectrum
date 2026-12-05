'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { ModeToggle } from '@/components/ui/ModeToggle'
import { useSpectrumStore } from '@/store/spectrumStore'
import { useFourierStore } from '@/store/fourierStore'
import { waveColours } from '@/lib/fourier/emContext'
import { activeFrequencies, planWindow } from '@/lib/fourier/timeScale'
import { decodeFourierState, encodeFourierState } from '@/lib/fourier/urlState'
import { SpectrumStrip } from './SpectrumStrip'
import { TimeScope } from './TimeScope'
import { WaveList } from './WaveList'
import { ExampleTiles } from './ExampleTiles'

const MODE_TOOLTIPS = {
  educational: 'Frequency, strength and on/off for each wave, in plain words',
  professional: 'Adds phase, DC offset, the sum formula and the numbers behind the picture',
}
/** Set once the visitor has added a wave; the first-visit hint is not shown again. */
const ONBOARDED_KEY = 'em-spectrum:fourier-onboarded:v1'

type Tab = 'strip' | 'waves' | 'examples'

function currentLink(): string {
  const { composition } = useFourierStore.getState()
  const pro = useSpectrumStore.getState().activeMode === 'professional'
  return `${window.location.origin}${window.location.pathname}?${encodeFourierState(composition, pro)}`
}

export function FourierLab() {
  const pro = useSpectrumStore(s => s.activeMode) === 'professional'
  const composition = useFourierStore(s => s.composition)
  const [tab, setTab] = useState<Tab>('strip')
  const [helpOpen, setHelpOpen] = useState(false)
  const [copied, setCopied] = useState<'no' | 'yes' | 'failed'>('no')
  const [hint, setHint] = useState(false)
  const helpRef = useRef<HTMLDivElement>(null)

  // Restore a shared composition once, on mount (the static HTML has the default one).
  // A first-time visitor on the plain page gets the hint on the strip instead.
  useEffect(() => {
    const saved = decodeFourierState(window.location.search)
    if (saved) {
      useFourierStore.getState().setComposition(saved.composition)
      if (saved.pro) useSpectrumStore.getState().setMode('professional')
      return
    }
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage exists only after mount
      if (window.localStorage.getItem(ONBOARDED_KEY) !== '1') setHint(true)
    } catch {
      // Storage blocked (private mode, sandboxed frame): no hint, nothing else changes.
    }
  }, [])

  // Keep the URL shareable: debounced like the spectrum page's viewport link.
  useEffect(() => {
    const t = window.setTimeout(() => {
      window.history.replaceState(null, '', `${window.location.pathname}?${encodeFourierState(composition, pro)}`)
    }, 300)
    return () => window.clearTimeout(t)
  }, [composition, pro])

  // "How it works" closes on Escape and on a click outside it.
  useEffect(() => {
    if (!helpOpen) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setHelpOpen(false) }
    const onDown = (e: PointerEvent) => {
      if (helpRef.current && !helpRef.current.contains(e.target as Node)) setHelpOpen(false)
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('pointerdown', onDown)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pointerdown', onDown)
    }
  }, [helpOpen])

  const plan = useMemo(() => planWindow(activeFrequencies(composition.components)), [composition.components])
  const colours = useMemo(() => waveColours(composition.components.map(c => c.freqHz)), [composition.components])

  const onboarded = () => {
    if (!hint) return
    setHint(false)
    try { window.localStorage.setItem(ONBOARDED_KEY, '1') } catch { /* see above */ }
  }

  const copyLink = () => {
    const done = (state: 'yes' | 'failed') => {
      setCopied(state)
      window.setTimeout(() => setCopied('no'), 1600)
    }
    const link = currentLink()
    // The debounced URL may lag a moment behind: make the address bar match what was copied.
    window.history.replaceState(null, '', link)
    if (!navigator.clipboard) return done('failed')
    navigator.clipboard.writeText(link).then(() => done('yes')).catch(() => done('failed'))
  }
  const shareLabel = copied === 'yes' ? 'Link copied' : copied === 'failed' ? 'Copy it from the address bar' : 'Share link'

  const tabs: Array<[Tab, string]> = [
    ['strip', 'Spectrum'],
    ['waves', `Waves (${composition.components.length})`],
    ['examples', 'Examples'],
  ]

  return (
    <div className="fourier-layout">
      <header className="spectrum-header fl-header" role="banner">
        <Link href="/" className="header-logo fl-logo" aria-label="EM Spectrum home">EM Spectrum</Link>
        <nav className="fl-nav-tabs" aria-label="Sections">
          <Link href="/spectrum/" className="fl-back" aria-label="Back to the spectrum map">‹</Link>
          <Link href="/spectrum/" className="fl-tab">Spectrum map</Link>
          <span className="fl-tab on" aria-current="page">Fourier Lab</span>
        </nav>
        <h1 className="fl-title">Fourier Lab</h1>
        <div className="fl-header-actions">
          <ModeToggle tooltips={MODE_TOOLTIPS} />
          <div className="fl-help" ref={helpRef}>
            <button
              type="button"
              className="fl-btn quiet fl-help-toggle"
              aria-expanded={helpOpen}
              aria-controls="fl-help-pop"
              aria-label="How it works"
              onClick={() => setHelpOpen(v => !v)}
            >
              <span className="fl-wide">How it works</span><span className="fl-narrow" aria-hidden>⋯</span>
            </button>
            <div id="fl-help-pop" className="fl-pop" hidden={!helpOpen}>
              <h2>How it works</h2>
              <ol>
                <li><span className="fl-badge" aria-hidden>1</span><span><b>Pick waves.</b> Tap the strip to add one. Drag its dot sideways to change how fast it wiggles, up to make it stronger. The coloured bar above the strip is the whole spectrum: tap a band to go there.</span></li>
                <li><span className="fl-badge" aria-hidden>2</span><span><b>Watch them add up.</b> Thin coloured lines are each wave alone. The bright line is all of them at once. Step through “add them one by one” to see it build.</span></li>
                <li><span className="fl-badge" aria-hidden>3</span><span><b>Too fast to see?</b> A wave that wiggles too tightly for the picture shows as a shaded band. The magnifier under the picture shows the wiggles inside the marked slice; drag the slice to move it.</span></li>
                <li><span className="fl-badge" aria-hidden>4</span><span><b>Zoom like on the map.</b> Wheel or pinch to zoom, drag to move, right-drag for fine zoom, or use the 1 2 3 5 10 buttons. Works on the strip and on the result.</span></li>
              </ol>
              <button type="button" className="fl-btn fl-pop-share" onClick={copyLink}>{shareLabel}</button>
            </div>
          </div>
          <button type="button" className="fl-btn fl-share fl-wide" onClick={copyLink}>
            <span aria-live="polite">{shareLabel}</span>
          </button>
        </div>
      </header>

      <main className="fl-main">
        <div className="fl-left">
          <div className={`fl-tabbed${tab === 'strip' ? ' show' : ''}`}>
            <SpectrumStrip pro={pro} colours={colours} hint={hint} onAdd={onboarded} />
          </div>
          <TimeScope plan={plan} pro={pro} colours={colours} />
        </div>

        <div className="fl-mtabs" role="tablist" aria-label="Controls">
          {tabs.map(([id, label]) => (
            <button key={id} type="button" role="tab" className="fl-mtab" aria-selected={tab === id} onClick={() => setTab(id)}>
              {label}
            </button>
          ))}
        </div>

        <aside className="fl-side">
          <div className={`fl-tabbed${tab === 'examples' ? ' show' : ''}`}>
            <ExampleTiles onLoad={onboarded} />
          </div>
          <div className={`fl-tabbed fl-tabbed-grow${tab === 'waves' ? ' show' : ''}`}>
            <WaveList pro={pro} colours={colours} onAdd={onboarded} />
          </div>
        </aside>
      </main>
    </div>
  )
}
