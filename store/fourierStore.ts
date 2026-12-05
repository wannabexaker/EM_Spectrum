import { createStore } from 'zustand/vanilla'
import { useStore } from 'zustand'
import { clampBand, fitWorkBand, zoomBand } from '@/lib/fourier/axis'
import { defaultComposition, getPreset } from '@/lib/fourier/presets'
import { wrapPhase } from '@/lib/fourier/synth'
import { MAX_COMPONENTS } from '@/lib/fourier/urlState'
import { clampFrequency } from '@/lib/zoom/logMapper'
import type { Interval } from '@/lib/fourier/view'
import type { Composition, FourierComponent, FourierPresetId, WorkBand } from '@/types/fourier'

/** Waves a person can add by hand in Educational mode; Professional allows MAX_COMPONENTS. */
export const SIMPLE_MODE_LIMIT = 12

interface FourierStore {
  composition: Composition
  selectedId: string | null
  /** The preset last loaded, until the composition is edited. */
  presetId: FourierPresetId | null
  nextId: number

  // View state. None of it is part of a shared link.
  /** The wave under the pointer, in the strip or in the list: highlighted in every view. */
  hoverId: string | null
  /** "Add them one by one": how many waves the scope adds up; null means all. */
  buildCount: number | null
  /** Draw each wave on its own behind the sum. */
  showParts: boolean
  /** The scope's time window in seconds; null means the whole pattern. */
  timeView: Interval | null
  /** Where the magnifier's slice sits in the scope, 0..1 across the picture. */
  sliceAt: number
  /** The last "add a wave" was refused because the list is full. */
  limitHit: boolean

  setHover: (id: string | null) => void
  setBuildCount: (count: number | null) => void
  setShowParts: (show: boolean) => void
  setTimeView: (view: Interval | null) => void
  setSliceAt: (at: number) => void

  setComposition: (composition: Composition) => void
  loadPreset: (id: FourierPresetId) => void
  /** Returns the new id, or null when the limit is reached. */
  addComponent: (freqHz: number, amp: number, limit: number) => string | null
  updateComponent: (id: string, patch: Partial<Omit<FourierComponent, 'id'>>) => void
  removeComponent: (id: string) => void
  removeAll: () => void
  enableAll: () => void
  select: (id: string | null) => void
  setDc: (dc: number) => void
  setWorkBand: (band: WorkBand) => void
  zoomWorkBand: (factor: number) => void
  fitWorkBand: () => void
}

function highestId(c: Composition): number {
  return c.components.reduce((m, k) => Math.max(m, Number(k.id.slice(1)) || 0), 0)
}

const initial = defaultComposition()

// Same vanilla pattern as spectrumStore: getInitialState() is a stable snapshot for SSR.
const fourierVanillaStore = createStore<FourierStore>()((set, get) => ({
  composition: initial,
  selectedId: null,
  presetId: null,
  nextId: highestId(initial) + 1,
  hoverId: null,
  buildCount: null,
  showParts: true,
  timeView: null,
  sliceAt: 0.27,
  limitHit: false,

  setHover: (hoverId) => set((s) => (s.hoverId === hoverId ? s : { hoverId })),
  setBuildCount: (buildCount) => set({ buildCount }),
  setShowParts: (showParts) => set({ showParts }),
  setTimeView: (timeView) => set({ timeView }),
  setSliceAt: (at) => set({ sliceAt: Math.min(Math.max(at, 0), 1) }),

  setComposition: (composition) =>
    set({
      composition, selectedId: null, hoverId: null, presetId: null, nextId: highestId(composition) + 1,
      buildCount: null, timeView: null, limitHit: false,
    }),

  loadPreset: (id) => {
    const preset = getPreset(id)
    if (!preset) return
    const composition = preset.build()
    set({
      composition, selectedId: null, hoverId: null, presetId: id, nextId: highestId(composition) + 1,
      buildCount: null, timeView: null, limitHit: false,
    })
  },

  addComponent: (freqHz, amp, limit) => {
    const { composition, nextId } = get()
    if (composition.components.length >= Math.min(limit, MAX_COMPONENTS)) {
      set({ limitHit: true })
      return null
    }
    const id = `c${nextId}`
    const component: FourierComponent = {
      id,
      freqHz: clampFrequency(freqHz),
      amp: Math.min(Math.max(amp, 0), 1),
      phaseRad: 0,
      enabled: true,
    }
    set({
      composition: { ...composition, components: [...composition.components, component] },
      selectedId: id,
      presetId: null,
      nextId: nextId + 1,
      // A wave added while stepping through the sum would otherwise be left out of it.
      buildCount: null,
      limitHit: false,
    })
    return id
  },

  updateComponent: (id, patch) =>
    set((s) => ({
      presetId: null,
      composition: {
        ...s.composition,
        components: s.composition.components.map(k => {
          if (k.id !== id) return k
          const next = { ...k, ...patch }
          next.freqHz = clampFrequency(next.freqHz)
          next.amp = Math.min(Math.max(next.amp, 0), 1)
          next.phaseRad = wrapPhase(next.phaseRad)
          return next
        }),
      },
    })),

  removeComponent: (id) =>
    set((s) => ({
      presetId: null,
      buildCount: null,
      limitHit: false,
      hoverId: s.hoverId === id ? null : s.hoverId,
      selectedId: s.selectedId === id ? null : s.selectedId,
      composition: { ...s.composition, components: s.composition.components.filter(k => k.id !== id) },
    })),

  removeAll: () =>
    set((s) => ({
      presetId: null, buildCount: null, hoverId: null, selectedId: null, timeView: null, limitHit: false,
      composition: { ...s.composition, components: [] },
    })),

  enableAll: () =>
    set((s) => ({
      presetId: null,
      composition: { ...s.composition, components: s.composition.components.map(k => ({ ...k, enabled: true })) },
    })),

  select: (selectedId) => set({ selectedId }),

  setDc: (dc) =>
    set((s) => ({ presetId: null, composition: { ...s.composition, dc: Math.min(Math.max(dc, -1), 1) } })),

  setWorkBand: (band) => set((s) => ({ composition: { ...s.composition, workBand: clampBand(band) } })),

  zoomWorkBand: (factor) =>
    set((s) => ({ composition: { ...s.composition, workBand: zoomBand(s.composition.workBand, factor) } })),

  fitWorkBand: () =>
    set((s) => ({ composition: { ...s.composition, workBand: fitWorkBand(s.composition.components) } })),
}))

export function useFourierStore<T>(selector: (state: FourierStore) => T): T {
  return useStore(fourierVanillaStore, selector)
}

useFourierStore.getState = (): FourierStore => fourierVanillaStore.getState()
