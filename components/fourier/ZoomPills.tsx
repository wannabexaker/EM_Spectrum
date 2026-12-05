'use client'
// The zoom readout and preset pills of the spectrum map's HUD (FrequencyHUD.tsx), for the
// lab's two views. Same classes, icon and rules, so they look and read the same on both
// pages: a magnifier with the current factor, and ×1 ×2 ×3 ×5 ×10, lit only when the
// readout shows exactly that number.
import { Icon } from '@/components/ui/Icon'
import { Tooltip } from '@/components/ui/Tooltip'
import { ZOOM_PRESETS, activeZoomPreset, formatZoom } from '@/lib/zoom/zoomPreset'

interface Props {
  /** 1 = the whole view (all waves on the strip, the whole pattern in the scope). */
  level: number
  onPick: (level: number) => void
  /** What is being zoomed, for screen readers: "the strip", "time". */
  what: string
}

export function ZoomPills({ level, onPick, what }: Props) {
  const active = activeZoomPreset(level)
  return (
    <div className="fl-zoom">
      <Tooltip text="Zoom level. Wheel or pinch to zoom, drag to move, right-drag for fine zoom">
        <span className="hud-zoom fl-zoom-read" role="status" aria-label={`Zoom of ${what}: ${formatZoom(level)}x`}>
          <Icon name="zoom" size={17} />
          <b>×{formatZoom(level)}</b>
        </span>
      </Tooltip>
      <div className="zoom-indicator" role="group" aria-label={`Zoom ${what}`}>
        {ZOOM_PRESETS.map(n => (
          <button
            key={n}
            type="button"
            className={`zoom-pill ${active === n ? 'active' : ''}`}
            onClick={() => onPick(n)}
            aria-label={`Zoom ${what} to ${n}x`}
            aria-pressed={active === n}
            title={n === 1 ? 'Show everything' : `Zoom to ×${n}`}
          >
            ×{n}
          </button>
        ))}
      </div>
    </div>
  )
}
