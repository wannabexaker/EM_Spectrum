'use client'

import { useEffect, useRef } from 'react'
import { formatFrequency } from '@/lib/zoom/logMapper'
import { useSpectrumStore } from '@/store/spectrumStore'
import { CopyCardLink } from '@/components/ui/CopyCardLink'
import type { EducationalExample } from '@/data/educationalExamples'
import { EDUCATIONAL_EXAMPLE_MAP } from '@/data/educationalExamples'
import { Icon } from '@/components/ui/Icon'

interface Props {
  example: EducationalExample
  x: number
  y: number
  canvasW: number
  canvasH: number
  onClose: () => void
  onNavigate: (example: EducationalExample) => void
}

export function EducationalPopup({ example, x, y, canvasW, canvasH, onClose, onNavigate }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const favoriteStoryIds = useSpectrumStore(s => s.favoriteStoryIds)
  const toggleFavoriteStory = useSpectrumStore(s => s.toggleFavoriteStory)
  const isFavorite = favoriteStoryIds.includes(example.id)

  useEffect(() => {
    let frame: number
    const handler = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose()
    }
    frame = requestAnimationFrame(() => {
      window.addEventListener('pointerdown', handler)
    })
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('pointerdown', handler)
    }
  }, [onClose])

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [onClose])

  const POPUP_W = 320
  const POPUP_H = 260
  const popupW = Math.min(POPUP_W, canvasW - 16)
  const left = Math.max(8, Math.min(x + 14, canvasW - popupW - 8))
  const top  = y + 24 + POPUP_H > canvasH ? Math.max(8, y - POPUP_H - 14) : y + 24

  const related = example.relatedIds
    .map(id => EDUCATIONAL_EXAMPLE_MAP.get(id))
    .filter(Boolean) as EducationalExample[]

  const dotColor = `#${example.color.toString(16).padStart(6, '0')}`

  return (
    <div
      ref={ref}
      className="edu-popup"
      style={{ left, top }}
      role="dialog"
      aria-label={example.label}
    >
      <button
        className={`feature-popup-favorite ${isFavorite ? 'active' : ''}`}
        onClick={() => toggleFavoriteStory(example.id)}
        aria-label={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
        aria-pressed={isFavorite}
        title={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
      >
        <Icon name="bookmark" filled={isFavorite} size={18} />
      </button>
      <button className="edu-popup-close" onClick={onClose} aria-label="Close">×</button>

      <div className="edu-popup-header">
        <span className="edu-popup-dot" style={{ background: dotColor }} />
        <div>
          <div className="edu-popup-label">{example.label}</div>
          <div className="edu-popup-meta">
            {formatFrequency(example.frequency)}
            {' · '}
            <span className="edu-popup-discovery">
              {example.discoveredBy}, {example.discoveredYear}
            </span>
          </div>
        </div>
      </div>

      {(example.confidence || example.atlasCategory) && (
        <div className="edu-popup-badges">
          {example.confidence && (
            <span className="edu-badge" data-confidence={example.confidence} title="Scientific confidence">
              {example.confidence}
            </span>
          )}
          {example.atlasCategory && (
            <span className="edu-badge edu-badge-domain" title="Domain">{example.atlasCategory}</span>
          )}
        </div>
      )}

      {example.claims && example.claims.length > 0 && (
        <div className="edu-popup-claims">
          <span className="edu-popup-related-label">What&apos;s verified vs not</span>
          {example.claims.map((c, i) => (
            <div className="edu-claim" key={i} data-confidence={c.confidence} title={c.confidence}>
              <span className="edu-claim-dot" />
              <span className="edu-claim-text">{c.label}</span>
              <span className="edu-claim-verdict">{c.confidence}</span>
            </div>
          ))}
        </div>
      )}

      <p className="edu-popup-story">{example.story}</p>

      {example.sources && example.sources.length > 0 && (
        <div className="edu-popup-sources">
          <span className="edu-popup-related-label">Sources</span>
          <div className="edu-popup-source-links">
            {example.sources.map((s, i) =>
              s.url ? (
                <a
                  key={i}
                  href={s.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="edu-source-link"
                  title={s.note ?? s.url}
                >
                  {s.label} ↗
                </a>
              ) : (
                <span key={i} className="edu-source-link edu-source-plain" title={s.note}>{s.label}</span>
              )
            )}
          </div>
        </div>
      )}

      {related.length > 0 && (
        <div className="edu-popup-related">
          <span className="edu-popup-related-label">Related</span>
          <div className="edu-popup-chips">
            {related.map(rel => (
              <button
                key={rel.id}
                className="edu-chip"
                style={{ '--chip-color': `#${rel.color.toString(16).padStart(6, '0')}` } as React.CSSProperties}
                onClick={() => onNavigate(rel)}
              >
                {rel.shortLabel}
                <span className="edu-chip-freq">{formatFrequency(rel.frequency)}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <CopyCardLink kind="edu" id={example.id} />
    </div>
  )
}
