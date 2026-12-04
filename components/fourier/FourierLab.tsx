'use client'
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { ModeToggle } from '@/components/ui/ModeToggle'
import { useSpectrumStore } from '@/store/spectrumStore'
import { useFourierStore } from '@/store/fourierStore'
import { FOURIER_PRESETS } from '@/lib/fourier/presets'
import { activeFrequencies, planWindow } from '@/lib/fourier/timeScale'
import { decodeFourierState, encodeFourierState } from '@/lib/fourier/urlState'
import { SpectrumStrip } from './SpectrumStrip'
import { TimeScope } from './TimeScope'
import { ComponentList } from './ComponentList'
import { ProReadout } from './ProReadout'

const MODE_TOOLTIPS = {
  educational: 'Frequency, strength and on/off for each wave, in plain words',
  professional: 'Adds phase, DC offset, the sum formula and the sampling numbers',
}

function currentLink(): string {
  const { composition } = useFourierStore.getState()
  const pro = useSpectrumStore.getState().activeMode === 'professional'
  return `${window.location.origin}${window.location.pathname}?${encodeFourierState(composition, pro)}`
}

export function FourierLab() {
  const pro = useSpectrumStore(s => s.activeMode) === 'professional'
  const composition = useFourierStore(s => s.composition)
  const presetId = useFourierStore(s => s.presetId)
  const [copied, setCopied] = useState(false)

  // Restore a shared composition once, on mount (the static HTML has the default one).
  useEffect(() => {
    const saved = decodeFourierState(window.location.search)
    if (!saved) return
    useFourierStore.getState().setComposition(saved.composition)
    if (saved.pro) useSpectrumStore.getState().setMode('professional')
  }, [])

  // Keep the URL shareable: debounced like the spectrum page's viewport link.
  useEffect(() => {
    const t = window.setTimeout(() => {
      window.history.replaceState(null, '', `${window.location.pathname}?${encodeFourierState(composition, pro)}`)
    }, 300)
    return () => window.clearTimeout(t)
  }, [composition, pro])

  const plan = useMemo(() => planWindow(activeFrequencies(composition.components)), [composition.components])

  const copyLink = () => {
    navigator.clipboard
      .writeText(currentLink())
      .then(() => {
        setCopied(true)
        window.setTimeout(() => setCopied(false), 1400)
      })
      .catch(() => {})
  }

  return (
    <div className="fourier-layout">
      <header className="spectrum-header fourier-header" role="banner">
        <Link href="/" className="header-logo" aria-label="EM Spectrum home">
          EM Spectrum
        </Link>
        <h1 className="fourier-title">Fourier Lab</h1>
        <div className="fourier-header-actions">
          <ModeToggle tooltips={MODE_TOOLTIPS} />
          <Link href="/spectrum/" className="fourier-btn fourier-link">
            Spectrum
          </Link>
        </div>
      </header>

      <main className="fourier-main">
        <section className="fourier-intro" aria-label="About the lab">
          <p>
            Build a signal from waves placed on the real electromagnetic spectrum. Each wave has a
            real frequency, so its band, its wavelength and the time axis below are all true. Add
            waves and watch the electric field they make together.
          </p>
          <div className="fourier-presets" role="group" aria-label="Examples">
            <span className="fourier-presets-label">Examples</span>
            {FOURIER_PRESETS.map(p => (
              <button
                key={p.id}
                type="button"
                className={`fourier-btn${presetId === p.id ? ' active' : ''}`}
                aria-pressed={presetId === p.id}
                title={p.description}
                onClick={() => useFourierStore.getState().loadPreset(p.id)}
              >
                {p.title}
              </button>
            ))}
            <button type="button" className="fourier-btn fourier-share" onClick={copyLink} aria-live="polite">
              {copied ? 'Link copied' : 'Copy link'}
            </button>
          </div>
          {presetId && (
            <p className="fourier-hint">{FOURIER_PRESETS.find(p => p.id === presetId)?.description}</p>
          )}
        </section>

        <div className="fourier-grid">
          <div className="fourier-views">
            <SpectrumStrip pro={pro} />
            <TimeScope plan={plan} pro={pro} />
          </div>
          <div className="fourier-side">
            <ComponentList pro={pro} />
            {pro && <ProReadout plan={plan} />}
          </div>
        </div>
      </main>
    </div>
  )
}
