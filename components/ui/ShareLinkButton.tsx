'use client'
// "Share link": copies a link to exactly what is on screen. A chain-link icon on desktop
// (with a tooltip that also confirms the copy), a plain text button where asked for.
import { useState } from 'react'
import { IconButton } from './IconButton'
import type { TooltipSide } from '@/lib/ui/tooltipPosition'

type State = 'idle' | 'copied' | 'failed'

const MESSAGE: Record<State, string> = {
  idle: 'Copy a link to exactly this view',
  copied: 'Link copied',
  failed: 'Could not copy. Copy it from the address bar',
}

interface Props {
  /** Builds the link at the moment of the click (and may update the address bar first). */
  getLink: () => string
  /** 'text' renders a labelled button, for menus on phones. */
  variant?: 'icon' | 'text'
  side?: TooltipSide
  className?: string
}

export function ShareLinkButton({ getLink, variant = 'icon', side, className = '' }: Props) {
  const [state, setState] = useState<State>('idle')

  const copy = () => {
    const done = (next: State) => {
      setState(next)
      window.setTimeout(() => setState('idle'), 1800)
    }
    const link = getLink()
    if (!navigator.clipboard) return done('failed')
    navigator.clipboard.writeText(link).then(() => done('copied')).catch(() => done('failed'))
  }

  const status = <span className="sr-only" role="status" aria-live="polite">{state === 'idle' ? '' : MESSAGE[state]}</span>

  if (variant === 'text') {
    return (
      <button type="button" className={className} onClick={copy}>
        {state === 'idle' ? 'Share link' : state === 'copied' ? 'Link copied' : 'Copy it from the address bar'}
        {status}
      </button>
    )
  }
  return (
    <IconButton
      icon="link"
      label="Share link"
      tip={MESSAGE[state]}
      tipOpen={state !== 'idle'}
      side={side}
      className={`${className} ${state === 'copied' ? 'active' : ''}`.trim()}
      data-share-state={state}
      onClick={copy}
    >
      {status}
    </IconButton>
  )
}
