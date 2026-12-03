# EM Spectrum Explorer

Interactive log-scale atlas of the electromagnetic spectrum, 10⁻¹⁴ to 10²⁶ Hz, rendered with WebGL

Live: https://wannabexaker.github.io/em-spectrum/

## Contents

- [Overview](#overview)
- [Features](#features)
- [Architecture](#architecture)
- [Tech Stack](#tech-stack)
- [Installation](#installation)
- [Usage](#usage)
- [Testing](#testing)
- [Deployment](#deployment)
- [Project Structure](#project-structure)
- [Notes](#notes)
- [Future Improvements](#future-improvements)
- [License](#license)

## Overview

Forty decades of frequency on one logarithmic axis, from Milankovitch climate cycles to gamma rays, drawn on a PixiJS canvas inside a Next.js static export. Seven lanes carry the EM regions; an eighth carries oscillations that share the axis but not the medium: sound, seismic waves, biological rhythms, orbital cycles. Educational mode pins phenomena with their scientific confidence and sources. Professional mode shows ITU sub-bands and real technology allocations with the standards that govern them. There is no server: every page is static HTML and the data ships in the bundle.

## Features

- Logarithmic pan and zoom across the full 40 decades (0.5× to 5000×)
- Eight lanes: radio, microwave, infrared, visible, ultraviolet, X-ray, gamma, and audio/mechanical
- Educational mode: pinned phenomena, each with a scientific-confidence rating, cited sources and a per-claim real-science-versus-myth breakdown
- Myths and claims lane: popular frequency claims plotted beside what actually occupies that band, with where each claim came from
- Professional mode: ITU sub-bands and technology allocations citing their governing standard (3GPP, IEEE, ETSI, ITU-R), with EU, US and JP regulatory notes
- Atlas filter by domain and confidence; layer filter in professional mode
- Overlapping markers collapse into counted badges that zoom in when clicked
- Search by name, frequency (`2.4 GHz`, `1e9`), wavelength (`550 nm`) or period (`90 bpm`)
- Deep links for the view (`?f=`, `?z=`) and for any open card (`?edu=`, `?feature=`, `?pro=`)
- Saved list for stories and features, kept in the browser
- Frequency or wavelength units, and an optional live readout of the frequency under the cursor
- Ionizing-hazard indicator from LOD 2, shown as colour plus a strip rather than colour alone
- Keyboard navigation of markers and cards, a screen-reader list of what is on the canvas, and a live region that announces changes
- A static page per band (`/radio-uhf/`, ...) for search engines

## Architecture

Three layers: a Zustand store holds the viewport, React hooks turn input into store updates, and a PixiJS renderer draws from the store. Bands come from `data/spectrum.json`, imported at build time and filtered to the viewport by `getBandsInViewport`. The renderer draws only when a dirty flag is set, so an idle canvas does no drawing work. Anything clickable the renderer decides at draw time (cluster badges, technology markers) is republished each frame, so a click can only hit something visible.

### Components

| Component | Role |
|---|---|
| `SpectrumRenderer` | PixiJS engine: lanes, pins, cluster badges, LOD containers, pre-allocated graphics pool |
| `SpectrumCanvas` | React wrapper: renderer lifecycle, hit-testing, keyboard navigation, screen-reader list |
| `useZoom` | Wheel, drag, pinch and right-drag input; clamps the viewport |
| `useSpectrumData` | Bands in the current viewport |
| `SidePanel` | Band detail panel with Overview, Applications, Hazards and Physics tabs |
| `FeaturePopup`, `EducationalPopup`, `ProInfoPopup` | Cards for features, stories, and sub-bands or allocations |
| `SearchBar` | Fuse.js search plus the frequency, wavelength and period parser |
| `FrequencyHUD` | Centre frequency and zoom readout, units, copy link, Saved list |

## Tech Stack

| Technology | Role |
|---|---|
| Next.js 16 | App Router, static export, metadata, robots and sitemap |
| React 19 | UI |
| TypeScript 5 | Language |
| PixiJS 8 | WebGL canvas |
| Zustand 5 | State |
| Framer Motion 12 | Panel transitions |
| Fuse.js 7 | Fuzzy search |
| Tailwind CSS 4 | Styling |
| Vitest, Playwright, axe-core | Unit tests, browser sweeps, accessibility checks |

## Installation

```bash
git clone https://github.com/wannabexaker/EM_Spectrum.git
cd EM_Spectrum
npm install
```

Requires Node.js 20.9 or later, the minimum for Next.js 16.

## Usage

```bash
npm run dev
```

Opens on http://localhost:3000; the visualizer is at `/spectrum/`.

- Scroll wheel: zoom toward the cursor
- Drag: pan
- Right-drag up or down: zoom
- Pinch: zoom on touch devices
- Click a band, pin or marker: open its card
- `Educational` / `Professional`: switch modes

```bash
npm run build
```

Writes a static site to `out/`. Set `NEXT_PUBLIC_BASE_PATH` when it is served under a path.

## Testing

```bash
npm run typecheck
npm run lint
npm test
npm run validate:data
npm run check:sources
```

`validate:data` checks that every educational entry sits in the right lane; `check:sources` fetches every source URL. Browser checks run against a URL, the live site by default:

```bash
npm run sweep
npm run cross-browser
```

`npm run serve:out` serves a local `out/` for them.

## Deployment

This repository has no workflow of its own. The portfolio repository's GitHub Pages workflow checks it out, builds it with `NEXT_PUBLIC_BASE_PATH=/em-spectrum`, and publishes the result under https://wannabexaker.github.io/em-spectrum/. A push here goes live with the portfolio's next deploy. `NEXT_PUBLIC_SITE_URL` overrides the origin used for canonical URLs, the sitemap and robots.

## Project Structure

```text
em-spectrum/
├── app/
│   ├── page.tsx             — landing page
│   ├── spectrum/            — the visualizer
│   ├── [band]/              — static page per band
│   ├── layout.tsx           — root layout and metadata
│   ├── robots.ts            — robots.txt
│   └── sitemap.ts           — sitemap.xml
├── components/
│   ├── spectrum/            — renderer, canvas, side panel
│   └── ui/                  — search, HUD, popups, toggles, filters
├── data/
│   ├── spectrum.json        — EM band definitions
│   ├── educationalExamples.ts — educational phenomena
│   ├── professionalSpectrum.ts — ITU sub-bands and technology allocations
│   ├── frequencyFeatures.ts — RF features and channels
│   ├── universalVibrationsAtlas.ts — non-EM atlas, including the myths lane
│   └── standardSources.ts   — links for the governing standards
├── hooks/                   — zoom, viewport, side panel, band data
├── lib/
│   ├── zoom/                — log mapping and LOD
│   ├── spectrum/            — cluster placement, feature ranges, atlas filter
│   ├── search/              — search index and query parser
│   ├── deeplink/            — URL state
│   └── siteUrl.ts           — the deployed origin, shared by metadata, robots and sitemap
├── store/spectrumStore.ts   — Zustand store
├── types/spectrum.ts        — shared types
├── scripts/                 — data validation, source check, browser sweeps, static server
└── docs/universal-vibrations-atlas.md — design of the cross-domain atlas
```

## Notes

- **Logarithmic mapping.** A linear axis would squeeze everything below the gigahertz into a sliver. On a log₁₀ axis every decade takes the same width.
- **Static export by design.** No backend, no database. The data is baked into the bundle at build time.
- **The service worker is retired.** `public/sw.js` unregisters itself and clears its caches, and the app removes any old registration on load. There is no offline mode.
- **Deep links are debounced.** The URL updates 300 ms after the view settles, so dragging does not flood the address bar.
- **Search reads numbers first.** Queries like `2.4 GHz`, `550 nm` or `90 bpm` become a frequency and list what sits there; only queries the parser cannot read go to Fuse.js.

## Future Improvements

- Continuous visible-light gradient drawn by a WebGL shader, in place of per-sub-band colours
- Crossfade between LOD levels instead of the current instant switch
- Export of the current view as PNG or SVG
- Listening to a band: its centre frequency transposed into the audible range
- An alternative 3D view with frequency, power and time axes

## License

Apache License 2.0, see [LICENSE](LICENSE).
