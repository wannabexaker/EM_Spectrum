'use client'
// Phase 5.3 — Spectrum Page Layout
// Phase 17 — URL state initialization
import { useEffect, useState } from 'react'
import Link from 'next/link'
import spectrumData from '@/data/spectrum.json'
import { SpectrumCanvas } from '@/components/spectrum/SpectrumCanvas'
import { SpectrumErrorBoundary } from '@/components/spectrum/SpectrumErrorBoundary'
import { SidePanel } from '@/components/spectrum/SidePanel'
import { SearchBar } from '@/components/ui/SearchBar'
import { LayerToggle } from '@/components/ui/LayerToggle'
import { ModeToggle } from '@/components/ui/ModeToggle'
import { EduAtlasFilter } from '@/components/ui/EduAtlasFilter'
import { ProLayerFilter } from '@/components/ui/ProLayerFilter'
import { OnboardingTour, openTour } from '@/components/ui/OnboardingTour'
import { DetailDensityToggle } from '@/components/ui/DetailDensityToggle'
import { UnitSwitcher } from '@/components/ui/UnitSwitcher'
import { CursorFrequencyToggle } from '@/components/ui/CursorFrequencyToggle'
import { RegulatoryRegionToggle } from '@/components/ui/RegulatoryRegionToggle'
import { FrequencyHUD } from '@/components/ui/FrequencyHUD'
import { SectionTabs } from '@/components/ui/SectionTabs'
import { ShareLinkButton } from '@/components/ui/ShareLinkButton'
import { IconButton } from '@/components/ui/IconButton'
import { Icon } from '@/components/ui/Icon'
import { useSpectrumStore } from '@/store/spectrumStore'
import { decodeDetailDensityPreference, decodeViewportState, encodeViewportState } from '@/lib/deeplink/urlState'
import { readBandParam, withoutBandParam } from '@/lib/deeplink/bandLink'
import type { SpectrumBand } from '@/types/spectrum'

const bands = spectrumData as SpectrumBand[]

/** A link to exactly this view. The address bar lags the view by a moment, so write it first. */
function currentViewLink(): string {
  const s = useSpectrumStore.getState()
  encodeViewportState(s.centerFrequency, s.zoomLevel, s.detailDensity)
  return window.location.href
}

export default function SpectrumPage() {
  // Phones only: the controls collapse behind one button so they stop occupying a third
  // of the screen. On desktop the same nav is the labelled bar under the header.
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    useSpectrumStore.getState().hydrateLocalPreferences()
  }, [])

  // Any pick inside the menu is a single decision, so close after it and hand the screen
  // straight back to the spectrum.
  useEffect(() => {
    if (!menuOpen) return
    const nav = document.getElementById('spectrum-controls')
    const onPick = (e: Event) => {
      const el = e.target as HTMLElement
      // Filter triggers open their own panel; leave the menu up for those.
      if (el.closest('.edu-filter-trigger')) return
      if (el.closest('button, a')) setMenuOpen(false)
    }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenuOpen(false) }
    nav?.addEventListener('click', onPick)
    window.addEventListener('keydown', onKey)
    return () => {
      nav?.removeEventListener('click', onPick)
      window.removeEventListener('keydown', onKey)
    }
  }, [menuOpen])

  // Phase 17 — initialize zoom from URL on mount (getState avoids subscribing)
  useEffect(() => {
    const store = useSpectrumStore.getState()
    const saved = decodeViewportState()
    if (saved) {
      if (saved.detailDensity) store.setDetailDensity(saved.detailDensity)
      store.setZoom(saved.centerFrequency, saved.zoomLevel)
    } else {
      const densityPref = decodeDetailDensityPreference()
      if (densityPref) store.setDetailDensity(densityPref)
    }

    // A band page (/radio-vhf/ …) arrives with ?band=<id>: open that band's panel. The
    // parameter is used once and taken out of the address, so it cannot go stale while
    // the visitor moves on.
    const bandId = readBandParam(window.location.search)
    if (bandId) {
      const band = bands.find(b => b.id === bandId)
      if (band) store.selectBand(band)
      const rest = withoutBandParam(window.location.search)
      window.history.replaceState(null, '', rest ? `?${rest}` : window.location.pathname)
    }
  }, [])

  return (
    <div className="spectrum-layout">
      {/* Header */}
      <header className="spectrum-header sx-header" role="banner">
        {/* The page had no level-one heading, so assistive tech had nothing naming it.
            It lives inside the banner so it is not content stranded outside a landmark. */}
        <h1 className="sr-only">Electromagnetic spectrum visualizer</h1>
        <Link href="/" className="header-logo" aria-label="EM Spectrum home">
          EM Spectrum
        </Link>
        <SectionTabs current="map" className="sx-desk" />

        <SearchBar />

        <div className="sx-header-right">
          {/* Mode decides what the whole canvas means: one permanent place, the same as
              in the Fourier Lab. */}
          <div className="header-mode-inline">
            <ModeToggle />
          </div>
          <IconButton
            icon="help"
            label="How it works"
            tip="How it works: a short guide to the map"
            className="sx-desk"
            onClick={openTour}
          />
          <ShareLinkButton getLink={currentViewLink} className="sx-desk" />
          <button
            className="header-menu-btn"
            onClick={() => setMenuOpen(o => !o)}
            aria-expanded={menuOpen}
            aria-controls="spectrum-controls"
            aria-label={menuOpen ? 'Close controls' : 'Open controls'}
          >
            <Icon name={menuOpen ? 'close' : 'menu'} />
          </button>
        </div>

        {/* The view controls: a labelled bar under the header on desktop, the menu on phones. */}
        <nav
          id="spectrum-controls"
          className="header-controls"
          data-open={menuOpen}
          aria-label="View controls"
        >
          <div className="menu-group sx-phone" data-label="Sections">
            <SectionTabs current="map" />
          </div>
          <div className="menu-group" data-label="Layers">
            <LayerToggle />
          </div>
          <div className="menu-group" data-label="Detail">
            <DetailDensityToggle />
          </div>
          <div className="menu-group" data-label="Filter">
            <EduAtlasFilter />
            <ProLayerFilter />
          </div>
          <div className="menu-group" data-label="Units">
            <UnitSwitcher />
          </div>
          {/* Region was display:none on phones, which quietly pinned every card's legal
              notes to "All". In the menu it works again. */}
          <div className="menu-group" data-label="Region">
            <RegulatoryRegionToggle />
          </div>
          <div className="menu-group menu-group-display" data-label="Display">
            <CursorFrequencyToggle />
          </div>
          <div className="menu-group sx-phone" data-label="This view">
            <button type="button" className="sx-menu-btn" onClick={openTour}>How it works</button>
            <ShareLinkButton getLink={currentViewLink} variant="text" className="sx-menu-btn" />
          </div>
        </nav>

        {menuOpen && (
          <button
            className="header-menu-scrim"
            aria-label="Close controls"
            onClick={() => setMenuOpen(false)}
          />
        )}
      </header>

      {/* Canvas area */}
      <main
        className="canvas-area"
        role="main"
        aria-label="Electromagnetic spectrum visualizer"
      >
        <SpectrumErrorBoundary>
          <SpectrumCanvas />
        </SpectrumErrorBoundary>
        <SidePanel />
        <OnboardingTour />
      </main>

      {/* HUD */}
      <footer role="contentinfo">
        <FrequencyHUD />
      </footer>
    </div>
  )
}
