import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('@/utils/haptics', () => ({ haptic: vi.fn() }))
vi.mock('@/lib/dataService', () => ({
  loadLocal: () => null,
  loadLocalAsync: vi.fn(),
  migrateToIndexedDB: vi.fn(() => Promise.resolve()),
  saveLocal: vi.fn(() => Promise.resolve({ ok: true })),
  IS_FIRST_VISIT: false,
  initPhotos: vi.fn(() => Promise.resolve({})),
  savePhotos: vi.fn(() => Promise.resolve({ ok: true })),
  removePhoto: vi.fn(() => Promise.resolve()),
  syncTimelineRemote: vi.fn(() => Promise.resolve()),
  syncEventsRemote: vi.fn(() => Promise.resolve()),
  removeEventRemote: vi.fn(() => Promise.resolve()),
  removeTimelineRemote: vi.fn(() => Promise.resolve()),
}))
vi.mock('@/lib/photoSync', () => ({
  uploadPhotos: vi.fn(() => Promise.resolve({ succeeded: [], failed: [] })),
  deleteRemotePhoto: vi.fn(() => Promise.resolve(true)),
  clearRemotePhotoUrls: vi.fn(),
}))
vi.mock('@/lib/photoStore', () => ({ getPhotoBlob: vi.fn(() => Promise.resolve(null)), revokeAllObjectUrls: vi.fn() }))

import useTimelineStore from '../useTimelineStore'
import { getTimelinePhotoNames } from '../selectors'
import { initPhotos, loadLocalAsync, removePhoto } from '@/lib/dataService'
import { deleteRemotePhoto } from '@/lib/photoSync'
import { revokeAllObjectUrls } from '@/lib/photoStore'
import { UNDO_WINDOW_MS } from '@/utils/constants'

const ev = (id, photos = []) => ({ id, title: id, dateStart: '2020', people: [], tags: [], photos })
const tl = (id, events) => ({ id, name: id, events })
const store = () => useTimelineStore.getState()

let toasts
beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  localStorage.clear()
  toasts = []
  const a = [ev('a1', ['a.jpg']), ev('a2')]
  useTimelineStore.setState({
    _hydrating: false,
    timelines: [tl('tl_A', a), tl('tl_B', [ev('b1', ['b.jpg'])])],
    activeTimelineId: 'tl_A',
    events: a,
    photoMap: { 'a.jpg': 'blob:a', 'b.jpg': 'blob:b', 'loose.jpg': 'blob:loose' },
    photoOrder: ['a.jpg', 'loose.jpg', 'b.jpg'],
    showToast: (message, options) => toasts.push({ message, ...options }),
  })
})
afterEach(() => vi.useRealTimers())

describe('photos and timelines', () => {
  it('still has every photo after switching away and back', async () => {
    const before = store().photoMap
    await store().loadTimeline('tl_B')
    expect(store().photoMap).toEqual(before)
    await store().loadTimeline('tl_A')
    expect(store().photoMap).toEqual(before)
    expect(revokeAllObjectUrls).not.toHaveBeenCalled()
  })

  it('keeps photos when a timeline is created, copied in or deleted', async () => {
    const before = store().photoMap
    await store().createNewTimeline('New')
    expect(store().photoMap).toEqual(before)
    const id = await store().saveCurrentAsTimeline('Copy', [ev('x')])
    expect(store().photoMap).toEqual(before)
    store().deleteTimeline(id)
    expect(store().photoMap).toEqual(before)
  })

  it('lists the open timeline’s photos and the ones not linked anywhere', () => {
    expect(getTimelinePhotoNames(store())).toEqual(['a.jpg', 'loose.jpg'])
  })

  it('keeps photos added before the saved ones have loaded', async () => {
    useTimelineStore.setState({ photoMap: { 'new.jpg': 'data:new' }, photoOrder: ['new.jpg'] })
    initPhotos.mockResolvedValueOnce({ 'old.jpg': 'blob:old' })
    await store().hydratePhotos()
    expect(store().photoMap).toEqual({ 'new.jpg': 'data:new', 'old.jpg': 'blob:old' })
    expect(store().photoOrder.sort()).toEqual(['new.jpg', 'old.jpg'])
  })
})

describe('deletePhoto', () => {
  it('waits for the undo window before the photo is really gone', () => {
    store().deletePhoto('a.jpg')
    expect(store().photoMap).not.toHaveProperty('a.jpg')
    expect(store().events[0].photos).toEqual([])
    expect(removePhoto).not.toHaveBeenCalled()
    vi.advanceTimersByTime(UNDO_WINDOW_MS)
    expect(removePhoto).toHaveBeenCalledWith('a.jpg')
    expect(deleteRemotePhoto).toHaveBeenCalledWith('a.jpg')
  })

  it('comes back linked, in its old place, from the toast', () => {
    store().deletePhoto('a.jpg')
    toasts.at(-1).onAction()
    vi.advanceTimersByTime(UNDO_WINDOW_MS)
    expect(store().photoMap['a.jpg']).toBe('blob:a')
    expect(store().photoOrder).toEqual(['a.jpg', 'loose.jpg', 'b.jpg'])
    expect(store().events[0].photos).toEqual(['a.jpg'])
    expect(removePhoto).not.toHaveBeenCalled()
  })

  it('comes back with Ctrl+Z too', () => {
    store().deletePhoto('a.jpg')
    store().undo()
    expect(store().photoMap['a.jpg']).toBe('blob:a')
    expect(store().events[0].photos).toEqual(['a.jpg'])
    vi.advanceTimersByTime(UNDO_WINDOW_MS)
    expect(removePhoto).not.toHaveBeenCalled()
  })

  it('only unlinks a photo another timeline uses', () => {
    useTimelineStore.setState({ events: [ev('a1', ['b.jpg'])] })
    store().deletePhoto('b.jpg')
    vi.advanceTimersByTime(UNDO_WINDOW_MS)
    expect(store().events[0].photos).toEqual([])
    expect(store().photoMap['b.jpg']).toBe('blob:b')
    expect(removePhoto).not.toHaveBeenCalled()
  })
})

describe('relinkPhoto', () => {
  it('moves the photo in one undo step', () => {
    store().relinkPhoto('a.jpg', 'a2')
    expect(store().events.map((e) => e.photos)).toEqual([[], ['a.jpg']])
    store().undo()
    expect(store().events.map((e) => e.photos)).toEqual([['a.jpg'], []])
  })

  it('unlinks everywhere without a target', () => {
    store().relinkPhoto('a.jpg', null)
    expect(store().events.map((e) => e.photos)).toEqual([[], []])
  })
})

describe('switching timelines', () => {
  it('leaves nothing of the last one behind', async () => {
    const filters = { search: '', people: [], tags: [], dateFrom: '', dateTo: '' }
    const dirty = { selectedEventIds: ['a1'], detailEvent: ev('a1'), reviewMode: true, filters }
    const clean = { selectedEventIds: [], detailEvent: null, reviewMode: false }
    const check = (label) => {
      expect(store(), label).toMatchObject(clean)
      // A new object, so the page starts over even when no filter was set
      expect(store().filters, label).not.toBe(filters)
      useTimelineStore.setState(dirty)
    }
    useTimelineStore.setState(dirty)
    await store().loadTimeline('tl_B')
    check('open')
    await store().createNewTimeline('New')
    check('create')
    await store().saveCurrentAsTimeline('Copy', [ev('x')])
    check('copy')
    store().deleteTimeline(store().activeTimelineId)
    check('delete')
  })

  it('forgets selected events once they’re gone', () => {
    useTimelineStore.setState({ selectedEventIds: ['a1', 'a2'] })
    store().deleteEvent('a1')
    expect(store().selectedEventIds).toEqual(['a2'])
    store().undo()
    store().addEvent(ev('a3'))
    store().selectEvents(['a2', 'a3'])
    store().undo()
    expect(store().selectedEventIds).toEqual(['a2'])
  })
})

describe('copying a shared timeline before the saved ones are read', () => {
  beforeEach(() => useTimelineStore.setState({ _hydrating: true, _loadError: false, timelines: [], events: [], activeTimelineId: null }))

  it('reads them first', async () => {
    loadLocalAsync.mockResolvedValue({ timelines: [tl('tl_A', [ev('a1')])], events: [ev('a1')], activeTimelineId: 'tl_A' })
    await store().saveCurrentAsTimeline('Copy', [ev('x')])
    expect(store().timelines.map((t) => t.name)).toEqual(['tl_A', 'Copy'])
    expect(store().timelines[0].events).toHaveLength(1)
  })

  it('copies nothing when they can’t be read', async () => {
    loadLocalAsync.mockRejectedValue(new Error('locked'))
    expect(await store().saveCurrentAsTimeline('Copy', [ev('x')])).toBeNull()
    expect(store().timelines).toEqual([])
  })
})
