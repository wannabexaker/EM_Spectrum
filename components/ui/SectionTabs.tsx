// The product's two halves, as tabs next to the logo. Same markup and classes on the map,
// in the Fourier Lab and on the landing, so the way between them is always in one place.
import Link from 'next/link'

interface Props {
  /** The section this page is; neither on the landing. */
  current?: 'map' | 'lab'
  className?: string
}

const SECTIONS = [
  { id: 'map', label: 'Spectrum map', href: '/spectrum/' },
  { id: 'lab', label: 'Fourier Lab', href: '/fourier/' },
] as const

export function SectionTabs({ current, className = '' }: Props) {
  return (
    <nav className={`fl-nav-tabs ${className}`.trim()} aria-label="Sections">
      {SECTIONS.map(s =>
        s.id === current ? (
          <span key={s.id} className="fl-tab on" aria-current="page">{s.label}</span>
        ) : (
          <Link key={s.id} href={s.href} className="fl-tab">{s.label}</Link>
        ),
      )}
    </nav>
  )
}
