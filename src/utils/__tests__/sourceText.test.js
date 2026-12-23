import { describe, it, expect } from 'vitest'
import { findDateMentions, locateEvent, markText, suggestTimelineName } from '../sourceText'

describe('findDateMentions', () => {
  it('finds years, decades, months, days and seasons, and marks the vague ones', () => {
    const found = findDateMentions(
      'Born in 1879. In the spring of 1946 he enlisted, married June 14, 1952, moved in late February 2024 and worked through the 1960s.'
    )
    expect(found.map((d) => [d.text, d.vague])).toEqual([
      ['1879', false],
      ['spring of 1946', true],
      ['June 14, 1952', false],
      ['late February 2024', true],
      ['1960s', true],
    ])
  })

  it('ignores other numbers and empty input', () => {
    expect(findDateMentions('Room 42, 12 people, 3000 miles')).toEqual([])
    expect(findDateMentions('')).toEqual([])
    expect(findDateMentions(null)).toEqual([])
  })
})

describe('locateEvent', () => {
  const text = "He was born in 1952. They married on June 14, 1952, at St. Mary's Church in Madison. Then they left."

  it('returns the sentence split around the date, not cut at "St."', () => {
    expect(locateEvent(text, { title: 'Married in Madison', dateRaw: 'June 14, 1952' })).toMatchObject({
      before: 'They married on ',
      match: 'June 14, 1952',
      after: ", at St. Mary's Church in Madison.",
    })
  })

  it('picks the sentence that shares words with the event when a year repeats', () => {
    const spot = locateEvent('In 1990 it rained. In 1990 Ana opened a bakery.', { title: 'Ana opened a bakery', dateRaw: '1990' })
    expect(spot.after).toBe(' Ana opened a bakery.')
  })

  it('returns null when the phrase is not in the text', () => {
    expect(locateEvent(text, { title: 'x', dateRaw: '1960' })).toBeNull()
    expect(locateEvent(text, { title: 'x', dateRaw: null })).toBeNull()
  })
})

describe('markText', () => {
  it('splits text around the marks and skips overlaps', () => {
    expect(markText('in 1990 and 1995', [{ index: 12, length: 4 }, { index: 3, length: 4 }, { index: 3, length: 4 }])).toEqual([
      { text: 'in ', mark: false },
      { text: '1990', mark: true },
      { text: ' and ', mark: false },
      { text: '1995', mark: true },
    ])
  })
})

describe('suggestTimelineName', () => {
  it('uses the person in most events, or the fallback', () => {
    expect(suggestTimelineName([{ people: ['Ana'] }, { people: ['Ana', 'Bo'] }, { people: [] }])).toBe('Ana')
    expect(suggestTimelineName([{ people: ['Ana'] }, { people: ['Bo'] }])).toBe('My timeline')
    expect(suggestTimelineName([])).toBe('My timeline')
  })
})
