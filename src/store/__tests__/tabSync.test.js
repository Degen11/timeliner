import { describe, it, expect } from 'vitest'
import { mergeTabs } from '../tabSync'

const ev = (id) => ({ id, title: id })
const tl = (id, events = [], updatedAt = '2026-01-01T00:00:00.000Z', name = id) => ({ id, name, events, updatedAt })
const LATER = '2026-01-02T00:00:00.000Z'
const mine = (over = {}) => ({ timelines: [tl('A', [ev('a')]), tl('B', [ev('b')])], activeTimelineId: 'A', events: [ev('a')], customTags: [], ...over })
const merge = (m, saved, options = {}) => mergeTabs(m, saved, { deletedHere: new Set(), deletedThere: new Set(), pending: false, ...options })
const ids = (list) => list.map((t) => t.id)

describe('mergeTabs', () => {
  it('changes nothing when both tabs hold the same', () => {
    expect(merge(mine(), mine())).toEqual({ updates: null, resave: false })
  })

  it('takes a timeline copied in from another tab and stays on its own', () => {
    const { updates, resave } = merge(mine(), mine({ timelines: [...mine().timelines, tl('C')], activeTimelineId: 'C', events: [ev('c')] }))
    expect(ids(updates.timelines)).toEqual(['A', 'B', 'C'])
    expect(updates.timelines[2].events).toEqual([ev('c')])
    expect(updates).not.toHaveProperty('activeTimelineId')
    expect(resave).toBe(false)
  })

  it('takes edits the other tab made to the same timeline', () => {
    const { updates } = merge(mine(), mine({ events: [ev('a'), ev('a2')] }))
    expect(updates.events).toEqual([ev('a'), ev('a2')])
  })

  it('takes edits made there before it moved to another timeline', () => {
    const there = mine({ timelines: [tl('A', [ev('a'), ev('a2')], LATER), tl('B', [ev('b')])], activeTimelineId: 'B', events: [ev('b')] })
    expect(merge(mine(), there).updates.events).toEqual([ev('a'), ev('a2')])
  })

  it('keeps edits still being saved here, and saves again', () => {
    const here = mine({ events: [ev('a'), ev('new')] })
    const { updates, resave } = merge(here, mine({ timelines: [...mine().timelines, tl('C')] }), { pending: true })
    expect(updates).not.toHaveProperty('events')
    expect(ids(updates.timelines)).toEqual(['A', 'B', 'C'])
    expect(resave).toBe(true)
  })

  it('never takes a missing timeline for a deleted one', () => {
    const here = mine({ timelines: [...mine().timelines, tl('C')] })
    expect(merge(here, mine())).toEqual({ updates: null, resave: true })
  })

  it('follows deletes, both ways', () => {
    const there = mine({ timelines: [tl('A', [ev('a')])] })
    expect(ids(merge(mine(), there, { deletedThere: new Set(['B']) }).updates.timelines)).toEqual(['A'])
    const here = mine({ timelines: [tl('A', [ev('a')])] })
    expect(merge(here, mine(), { deletedHere: new Set(['B']) })).toEqual({ updates: null, resave: true })
  })

  it('closes the open timeline when the other tab deleted it', () => {
    const there = mine({ timelines: [tl('B', [ev('b')])], activeTimelineId: null, events: [] })
    expect(merge(mine(), there, { deletedThere: new Set(['A']) }).updates).toMatchObject({ activeTimelineId: null, events: [] })
  })

  it('keeps the newer name', () => {
    const here = mine({ timelines: [tl('A', [ev('a')]), tl('B', [ev('b')], LATER, 'Renamed here')] })
    expect(merge(here, mine()).resave).toBe(true)
    expect(merge(mine(), here).updates.timelines[1].name).toBe('Renamed here')
  })

  it('opens the other tab’s first timeline in a tab that has none', () => {
    const empty = { timelines: [], activeTimelineId: null, events: [], customTags: [] }
    expect(merge(empty, mine()).updates).toMatchObject({ activeTimelineId: 'A', events: [ev('a')] })
  })
})
