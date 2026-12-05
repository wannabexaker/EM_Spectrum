import { describe, it, expect, beforeEach } from 'vitest'
import { useFourierStore, SIMPLE_MODE_LIMIT } from './fourierStore'
import { defaultComposition } from '@/lib/fourier/presets'
import { freeFrequency } from '@/lib/fourier/view'
import { MAX_COMPONENTS } from '@/lib/fourier/urlState'

const store = useFourierStore.getState

describe('fourier store', () => {
  beforeEach(() => store().setComposition(defaultComposition()))

  it('starts from one wave, the whole pattern in view and every wave in the sum', () => {
    const s = store()
    expect(s.composition.components.map(c => c.freqHz)).toEqual([100e6])
    expect(s.timeView).toBeNull()
    expect(s.buildCount).toBeNull()
    expect(s.selectedId).toBeNull()
  })

  // The owner's bug: the added wave sat on the frequency of the one already there.
  it('"Add wave" as the list does it never doubles an existing frequency', () => {
    for (let i = 0; i < 6; i++) {
      const { composition } = store()
      const id = store().addComponent(freeFrequency(composition.components, composition.workBand), 0.5, SIMPLE_MODE_LIMIT)
      expect(id).not.toBeNull()
    }
    const freqs = store().composition.components.map(c => c.freqHz)
    expect(new Set(freqs).size).toBe(freqs.length)
    expect(store().selectedId).toBe(store().composition.components[6].id)
  })

  it('a change of strength reaches the composition the scope draws from', () => {
    const id = store().addComponent(150e6, 0.5, SIMPLE_MODE_LIMIT)!
    const before = store().composition
    store().updateComponent(id, { amp: 0.9 })
    expect(store().composition).not.toBe(before)
    expect(store().composition.components[1].amp).toBe(0.9)
    store().updateComponent(id, { amp: 7 })
    expect(store().composition.components[1].amp).toBe(1)
  })

  it('refuses a wave past the limit and says so, until something changes', () => {
    for (let i = 1; i < SIMPLE_MODE_LIMIT; i++) store().addComponent(i * 1e6, 0.5, SIMPLE_MODE_LIMIT)
    expect(store().limitHit).toBe(false)
    expect(store().addComponent(5e8, 0.5, SIMPLE_MODE_LIMIT)).toBeNull()
    expect(store().limitHit).toBe(true)
    expect(store().composition.components).toHaveLength(SIMPLE_MODE_LIMIT)
    // Professional allows more.
    expect(store().addComponent(5e8, 0.5, MAX_COMPONENTS)).not.toBeNull()
    expect(store().limitHit).toBe(false)
  })

  it('loading an example is not an "add": 40 waves raise no limit warning', () => {
    store().loadPreset('white-light')
    expect(store().composition.components).toHaveLength(40)
    expect(store().limitHit).toBe(false)
    expect(store().presetId).toBe('white-light')
  })

  it('a new composition resets the view state that belonged to the old one', () => {
    store().loadPreset('square')
    store().setTimeView({ min: 10e-9, max: 40e-9 })
    store().setBuildCount(3)
    store().setHover('c2')
    store().select('c2')
    store().loadPreset('beats')
    const s = store()
    expect([s.timeView, s.buildCount, s.hoverId, s.selectedId]).toEqual([null, null, null, null])
  })

  it('adding or removing a wave ends the step-through, so no wave is silently left out', () => {
    store().loadPreset('square')
    store().setBuildCount(3)
    store().addComponent(170e6, 0.2, SIMPLE_MODE_LIMIT)
    expect(store().buildCount).toBeNull()
    store().setBuildCount(2)
    store().removeComponent('c1')
    expect(store().buildCount).toBeNull()
  })

  it('removing the hovered or selected wave lets go of it', () => {
    store().loadPreset('beats')
    store().select('c2')
    store().setHover('c2')
    store().removeComponent('c2')
    expect(store().selectedId).toBeNull()
    expect(store().hoverId).toBeNull()
  })

  it('clears all waves, switches all on, and keeps the slice inside the picture', () => {
    store().loadPreset('square')
    store().updateComponent('c3', { enabled: false })
    store().enableAll()
    expect(store().composition.components.every(c => c.enabled)).toBe(true)
    store().removeAll()
    expect(store().composition.components).toEqual([])
    store().setSliceAt(1.7)
    expect(store().sliceAt).toBe(1)
    store().setSliceAt(-3)
    expect(store().sliceAt).toBe(0)
  })
})
