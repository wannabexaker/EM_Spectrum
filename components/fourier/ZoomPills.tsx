'use client'
// The zoom readout and preset pills of the spectrum map's HUD (FrequencyHUD.tsx), for the
// lab's two views. Same classes, so they look and read the same on both pages.
import { ZOOM_PRESETS } from '@/hooks/useLinearZoom'

function formatZoom(z: number): string {
  if (z >= 1000) return String(Math.round(z))
  if (z >= 10) return z.toFixed(1).replace(/\.0$/, '')
  return z.toFixed(2).replace(/\.?0+$/, '')
}

interface Props {
  /** 1 = the whole view (all waves on the strip, the whole pattern in the scope). */
  level: number
  onPick: (level: number) => void
  /** What is being zoomed, for screen readers: "the strip", "time". */
  what: string
}

export function ZoomPills({ level, onPick, what }: Props) {
  return (
    <div className="fl-zoom">
      <span className="hud-zoom fl-zoom-read" title="Wheel or pinch to zoom, drag to move, right-drag for fine zoom">
        x{formatZoom(level)} zoom
      </span>
      <div className="zoom-indicator" role="group" aria-label={`Zoom ${what}`}>
        {ZOOM_PRESETS.map(n => (
          <button
            key={n}
            type="button"
            className={`zoom-pill ${Math.abs(Math.log10(level) - Math.log10(n)) < 0.08 ? 'active' : ''}`}
            onClick={() => onPick(n)}
            aria-label={`Zoom ${what} to ${n}x`}
            title={n === 1 ? 'Show everything' : `Zoom to ${n}x`}
          >
            {n}
          </button>
        ))}
      </div>
    </div>
  )
}
