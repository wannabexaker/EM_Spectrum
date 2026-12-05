'use client'

import { useRef, useState } from 'react'
import { useSpectrumStore } from '@/store/spectrumStore'
import { Icon, type IconName } from './Icon'
import { Tooltip } from './Tooltip'

interface LayerDef {
  key: 'EM' | 'sound' | 'applications' | 'hazards'
  /** Full name, for the accessible name. */
  label: string
  /** The word on the chip, beside its icon. */
  word: string
  icon: IconName
  color: string
  tooltip: string
}

const LAYERS: LayerDef[] = [
  {
    key: 'EM',
    label: 'EM Spectrum',
    word: 'EM',
    icon: 'wave',
    color: '#00d4ff',
    tooltip: 'Show or hide the electromagnetic bands',
  },
  {
    key: 'sound',
    label: 'Sound Waves',
    word: 'Sound',
    icon: 'sound',
    color: '#ffd60a',
    tooltip: 'Show or hide the sound and mechanical lane',
  },
  {
    key: 'applications',
    label: 'Applications',
    word: 'Apps',
    // A map pin, like the pins this layer puts on the map.
    icon: 'pin',
    color: '#00ff88',
    tooltip: 'Show or hide technologies and applications',
  },
  {
    key: 'hazards',
    label: 'Hazards',
    word: 'Hazards',
    icon: 'hazard',
    color: '#ff5c7a',
    tooltip: 'Show or hide the ionizing-radiation hazard markers',
  },
]

export function LayerToggle() {
  const showEM = useSpectrumStore(s => s.showEM)
  const showSound = useSpectrumStore(s => s.showSound)
  const showApplications = useSpectrumStore(s => s.showApplications)
  const showHazards = useSpectrumStore(s => s.showHazards)
  const toggleLayer = useSpectrumStore(s => s.toggleLayer)
  const [toast, setToast] = useState<{ key: LayerDef['key']; text: string } | null>(null)
  const toastTimer = useRef<number | null>(null)

  const isActive = (key: LayerDef['key']) => {
    if (key === 'EM') return showEM
    if (key === 'sound') return showSound
    if (key === 'applications') return showApplications
    if (key === 'hazards') return showHazards
    return false
  }

  const showToast = (key: LayerDef['key'], text: string) => {
    setToast({ key, text })
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 1000)
  }

  return (
    <div className="layer-toggle-group" role="group" aria-label="Layer toggles">
      {LAYERS.map(layer => {
        const active = isActive(layer.key)
        return (
          <Tooltip key={layer.key} text={layer.tooltip}>
            <button
              type="button"
              className={`layer-btn ${active ? 'active' : 'inactive'}`}
              style={{ '--layer-color': layer.color } as React.CSSProperties}
              onClick={() => {
                toggleLayer(layer.key)
                showToast(layer.key, active ? 'Hidden' : 'Shown')
              }}
              aria-pressed={active}
              aria-label={`${active ? 'Hide' : 'Show'} ${layer.label}`}
            >
              <Icon name={layer.icon} size={16} />
              <span className="layer-word">{layer.word}</span>
              {toast?.key === layer.key && (
                <span className="layer-toast" role="status">
                  {toast.text}
                </span>
              )}
            </button>
          </Tooltip>
        )
      })}
    </div>
  )
}
