import { describe, expect, it } from 'vitest'
import { placeCalendar } from '../placeCalendar'

const SIZE = { width: 320, height: 410 }
const PHONE = { width: 390, height: 844 }

describe('placeCalendar', () => {
  it('opens under its field', () => {
    expect(placeCalendar({ left: 20, top: 100, bottom: 144 }, SIZE, PHONE)).toEqual({ left: 20, top: 150 })
  })

  it('stays inside the right edge when the field sits there', () => {
    expect(placeCalendar({ left: 327, top: 100, bottom: 144 }, SIZE, PHONE).left).toBe(62)
  })

  it('opens above when only that side has room', () => {
    expect(placeCalendar({ left: 20, top: 700, bottom: 744 }, SIZE, PHONE)).toEqual({ left: 20, bottom: 150 })
  })

  it('fits on screen when neither side has room', () => {
    expect(placeCalendar({ left: 20, top: 180, bottom: 224 }, SIZE, { width: 844, height: 450 })).toEqual({ left: 20, top: 32 })
    expect(placeCalendar({ left: 20, top: 180, bottom: 224 }, SIZE, { width: 844, height: 390 }).top).toBe(8)
  })
})
