'use client'

import { useSpectrumStore } from '@/store/spectrumStore'
import { IconButton } from './IconButton'

/**
 * Toggles the frequency label that follows the pointer reticle.
 *
 * It is a pointer feature: on a touch screen there is no hovering cursor, so it only has
 * any effect mid-drag. That is why it sits in the menu on phones rather than taking one of
 * the few permanent slots in the bottom bar.
 */
export function CursorFrequencyToggle({ className = '' }: { className?: string }) {
  const showCursorFrequency = useSpectrumStore(s => s.showCursorFrequency)
  const toggleCursorFrequency = useSpectrumStore(s => s.toggleCursorFrequency)

  return (
    <IconButton
      icon="cursor"
      label="Frequency under the pointer"
      tip={showCursorFrequency ? 'The frequency under the pointer is shown on the map. Click to hide it' : 'Show the frequency under the pointer on the map'}
      side="top"
      className={`hud-cursor-toggle ${showCursorFrequency ? 'active' : ''} ${className}`.trim()}
      onClick={toggleCursorFrequency}
      aria-pressed={showCursorFrequency}
    />
  )
}
