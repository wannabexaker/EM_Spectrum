// The product's icon set: one stroke style, drawn on a 24 px grid. Used by the spectrum
// map and the Fourier Lab, so the same action looks the same on both.

const PATHS = {
  /** A chain link: copy a link to the current view. */
  link: <><path d="M10 14a4.5 4.5 0 0 0 6.4 0l3.2-3.2a4.5 4.5 0 0 0-6.4-6.4L11.9 5.7" /><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3.2 3.2a4.5 4.5 0 0 0 6.4 6.4l1.3-1.3" /></>,
  /** Three joined nodes: share one thing (a band). */
  share: <><circle cx="18" cy="5.5" r="2.5" /><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="18.5" r="2.5" /><path d="M8.2 10.8l7.6-4.1M8.2 13.2l7.6 4.1" /></>,
  help: <><circle cx="12" cy="12" r="9" /><path d="M9.6 9.3a2.5 2.5 0 1 1 3.7 2.2c-.8.5-1.3 1-1.3 2" /><path d="M12 17h.01" /></>,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  bookmark: <path d="M7 4h10v16l-5-3.6L7 20z" />,
  /** Two bookmarks: the list of saved things. */
  bookmarks: <><path d="M9 7h9v14l-4.5-3.2L9 21z" /><path d="M6 17V3h9" /></>,
  cursor: <><circle cx="12" cy="12" r="6.5" /><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4" /><path d="M12 12h.01" /></>,
  zoom: <><circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.3 15.3L21 21M8 10.5h5M10.5 8v5" /></>,
  search: <><circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.3 15.3L21 21" /></>,
  filter: <path d="M4 5h16l-6.2 7.6V19l-3.6-1.8v-4.6z" />,
  /** Layers: electromagnetic bands, sound, applications (a map pin, like the pins it shows), hazards. */
  wave: <path d="M2 12c2.2-7.5 4.6-7.5 6.7 0s4.5 7.5 6.6 0 4.5-7.5 6.7 0" />,
  sound: <><path d="M4 10v4h3.2L12 18V6l-4.8 4z" /><path d="M15.5 9.3a3.8 3.8 0 0 1 0 5.4M18.2 6.8a7.4 7.4 0 0 1 0 10.4" /></>,
  pin: <><path d="M12 21s-6.5-5.6-6.5-10.4a6.5 6.5 0 0 1 13 0C18.5 15.4 12 21 12 21z" /><circle cx="12" cy="10.4" r="2.3" /></>,
  hazard: <><path d="M12 4l9 15.5H3z" /><path d="M12 10v4.2M12 17h.01" /></>,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  trash: <><path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 12.5h9l1-12.5" /><path d="M10 10.5v6M14 10.5v6" /></>,
} as const

export type IconName = keyof typeof PATHS

interface Props {
  name: IconName
  size?: number
  /** Draw the shape solid (the saved state of a bookmark). */
  filled?: boolean
}

export function Icon({ name, size = 20, filled = false }: Props) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {PATHS[name]}
    </svg>
  )
}
