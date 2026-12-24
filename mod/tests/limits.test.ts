import { describe, expect, test } from 'claude-code/testing'

import { current, dayKey, markAt, record } from '../hooks/limits'
import type { Ledger } from '../hooks/limits'
import { resetLabel, segmentsOf, short } from '../hooks/view'

const HOUR = 3_600_000
const at = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute).getTime() // Dec 24, 2026 is a Thursday
const week = (percent: number, resetsAt = at(31, 0)) => ({ weekly: { percent, resetsAt } })

describe('the day', () => {
  test('starts at 4 AM', async () => {
    expect(dayKey(at(25, 3))).toBe(dayKey(at(24, 23)))
    expect(dayKey(at(25, 4))).not.toBe(dayKey(at(24, 23)))
  })

  test('the mark sits a share past the first reading and stays there', async () => {
    let held = record({}, week(31), at(24, 9))
    expect(markAt(held, 18, at(24, 9))).toBe(49)
    held = record(held, week(44), at(24, 15))
    expect(markAt(held, 18, at(24, 15))).toBe(49)
    held = record(held, week(47), at(25, 9))
    expect(markAt(held, 18, at(25, 9))).toBe(65)
  })

  test('a weekly reset leaves what is left of the share', async () => {
    let held = record({}, week(80), at(24, 9))
    held = record(held, week(90), at(24, 12))
    held = record(held, week(1, at(31, 13)), at(24, 14))
    expect(markAt(held, 18, at(24, 14))).toBe(8)
  })

  test('a reset nobody reported yet counts too', async () => {
    let held = record({}, week(80, at(24, 13)), at(24, 9))
    held = record(held, week(90, at(24, 13)), at(24, 12))
    const now = current(held, at(24, 14))
    expect(now.weekly?.percent).toBe(0)
    expect(markAt(now, 18, at(24, 14))).toBe(8)
    // The first real reading after it changes nothing about the day.
    expect(markAt(record(now, week(2, at(31, 13)), at(24, 15)), 18, at(24, 15))).toBe(8)
  })

  test('the mark stops at the end of the bar, and rests at the weekend', async () => {
    expect(markAt(record({}, week(92), at(24, 9)), 18, at(24, 9))).toBe(100)
    expect(markAt(record({}, week(20), at(26, 9)), 18, at(26, 9))).toBe(null)
    expect(markAt(record({}, week(20), at(24, 9)), 0, at(24, 9))).toBe(null)
  })
})

test('a point of jitter between sessions is no reset, and an ended window is ignored', async () => {
  let held: Ledger = record({}, week(30), at(24, 9))
  held = record(held, week(36), at(24, 10))
  held = record(held, week(35), at(24, 10))
  expect(markAt(held, 18, at(24, 10))).toBe(48)
  expect(record(held, week(99, at(24, 0)), at(24, 11))).toEqual(held)
  // The reset time drifting later without a drop is the same week.
  expect(markAt(record(held, week(37, at(31, 0) + 5 * HOUR), at(24, 12)), 18, at(24, 12))).toBe(48)
})

test('labels', async () => {
  expect(short(289_300)).toBe('289K')
  expect(short(999_800)).toBe('1M')
  expect(resetLabel({ percent: 1, resetsAt: at(24, 9, 10) }, at(24, 8))).toBe('9:10 AM')
  expect(resetLabel({ percent: 1, resetsAt: at(31, 0) }, at(24, 8))).toBe('Dec 31')
  expect(resetLabel({ percent: 1, resetsAt: at(25, 0, 5) }, at(24, 22), true)).toBe('12:05 AM')
})

test('segments add up to the rounded total', async () => {
  const parts = Array.from({ length: 8 }, (_, i) => ({ color: `c${i}`, tokens: 1_400 }))
  expect(segmentsOf(parts, 100_000).reduce((n, s) => n + s.width, 0)).toBe(11)
  expect(segmentsOf([{ color: 'a', tokens: 500 }], 100)).toEqual([{ color: 'a', width: 100 }])
})
