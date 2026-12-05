'use client'

import Link from 'next/link'
import ShaderBackground from '@/components/ui/shader-background'
import { SectionTabs } from '@/components/ui/SectionTabs'

const HIGHLIGHTS = [
  {
    title: '40 decades',
    text: 'Radio waves to cosmic gamma rays, and the slow cycles below them, on one logarithmic axis.',
  },
  {
    title: 'Infinite zoom',
    text: 'Pan and zoom from the whole spectrum down to a single Wi-Fi channel.',
  },
  {
    title: 'Real applications',
    text: 'Wi-Fi, GPS, 5G, fibre optics, medical imaging and 130 sourced stories.',
  },
]

// One screen: the header the map and the lab share, the hero, both ways in, and the three
// highlights. (The controls guide that used to hide on a second "floor" now lives in the
// map's "How it works", where it is needed.)
export default function LandingPage() {
  return (
    <div className="landing-page lp" style={{ background: 'transparent' }}>
      <ShaderBackground />
      <div className="starfield" aria-hidden />
      <div className="scanlines" aria-hidden />

      <header className="spectrum-header lp-header" role="banner">
        <Link href="/" className="header-logo" aria-label="EM Spectrum home" aria-current="page">
          EM Spectrum
        </Link>
        <SectionTabs />
      </header>

      <main className="landing-content lp-main">
        <section className="lp-hero" aria-label="EM Spectrum introduction">
          <p className="landing-eyebrow">Interactive Science Visualization</p>

          <h1 className="landing-title">The Electromagnetic Spectrum</h1>

          <p className="landing-subtitle">
            From 10⁻¹⁴ Hz to 10²⁶ Hz — explore every frequency in the universe.
            Infinite zoom. Real-world applications. Full physics detail.
          </p>

          <div className="spectrum-preview" aria-label="Spectrum preview" role="img" />

          <div className="cta-group">
            <Link href="/spectrum/" className="cta-button">
              Explore the spectrum →
            </Link>
            <Link href="/fourier/" className="cta-button lp-cta-second">
              Open the Fourier Lab →
            </Link>
          </div>
        </section>

        <section className="feature-cards lp-cards" aria-label="Highlights">
          {HIGHLIGHTS.map(h => (
            <div key={h.title} className="feature-card">
              <h2 className="feature-card-title">{h.title}</h2>
              <p className="feature-card-desc">{h.text}</p>
            </div>
          ))}
        </section>
      </main>
    </div>
  )
}
