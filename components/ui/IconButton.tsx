'use client'
// A button that is only an icon: it always has an accessible name and a tooltip that says
// what it does.
import type { ButtonHTMLAttributes } from 'react'
import { Icon, type IconName } from './Icon'
import { Tooltip } from './Tooltip'
import type { TooltipSide } from '@/lib/ui/tooltipPosition'

interface Props extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label' | 'title'> {
  icon: IconName
  /** Accessible name: what the control is ("Share link"). */
  label: string
  /** Tooltip: what it does ("Copy a link to exactly this view"). Defaults to the label. */
  tip?: string
  side?: TooltipSide
  /** Hold the tooltip open (to confirm what the click did). */
  tipOpen?: boolean
  /** Draw the icon solid. */
  filled?: boolean
  /** A small count on the corner (the number of saved items). */
  badge?: number
}

export function IconButton({ icon, label, tip, side, tipOpen, filled, badge, className = '', children, ...rest }: Props) {
  return (
    <Tooltip text={tip ?? label} side={side} forceOpen={tipOpen}>
      <button type="button" {...rest} className={`ui-ib ${className}`.trim()} aria-label={label}>
        <Icon name={icon} filled={filled} />
        {badge !== undefined && badge > 0 && <span className="ui-ib-badge" aria-hidden>{badge}</span>}
        {children}
      </button>
    </Tooltip>
  )
}
