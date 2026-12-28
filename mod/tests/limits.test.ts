import { describe, expect, test } from 'claude-code/testing'

import { historyOf, noteCompaction, notePeak, pie, summary } from '../hooks/history'
import type { Peaks } from '../hooks/history'
import { current, dayKey, markAt, paceAt, record } from '../hooks/limits'
import type { Ledger } from '../hooks/limits'
import { resetLabel, segmentsOf, short } from '../hooks/view'

const HOUR = 3_600_000
const at = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute).getTime() // Dec 24, 2026 is a Thursday
const week = (percent: number, resetsAt = at(31, 0)) => ({ weekly: { percent, resetsAt } })

const near = (n: number | null) => (n === null ? null : Math.round(n * 1000) / 1000)

describe('the day', () => {
  test('starts at 4 AM', async () => {
    expect(dayKey(at(25, 3))).toBe(dayKey(at(24, 23)))
    expect(dayKey(at(25, 4))).not.toBe(dayKey(at(24, 23)))
  })

  // Thu Dec 24 4 AM to a reset at midnight going into Thu Dec 31 is 6.83 days.
  const to31 = 6 + 20 / 24

  test('the mark is an even share past the first reading and stays there', async () => {
    let held = record({}, week(31), at(24, 9))
    const mark = 31 + (95 - 31) / to31
    expect(near(markAt(held, 5, at(24, 9)))).toBe(near(mark))
    held = record(held, week(44), at(24, 15))
    expect(near(markAt(held, 5, at(24, 15)))).toBe(near(mark))
    held = record(held, week(47), at(25, 9))
    expect(near(markAt(held, 5, at(25, 9)))).toBe(near(47 + (95 - 47) / (to31 - 1)))
  })

  test('weekends get a share, and the last day takes all that is left above the reserve', async () => {
    expect(near(markAt(record({}, week(25), at(26, 9)), 5, at(26, 9)))).toBe(near(25 + 70 / (to31 - 2)))
    expect(markAt(record({}, week(60), at(30, 9)), 5, at(30, 9))).toBe(95)
    expect(markAt(record({}, week(60), at(30, 9)), 0, at(30, 9))).toBe(100)
    expect(markAt(record({}, week(60), at(30, 9)), 10, at(30, 9))).toBe(90)
  })

  test('nothing is left for today once the reserve is reached', async () => {
    expect(markAt(record({}, week(97), at(24, 9)), 5, at(24, 9))).toBe(97)
  })

  test('a weekly reset leaves what is left of the share', async () => {
    let held = record({}, week(80, at(24, 13)), at(24, 9))
    held = record(held, week(82, at(24, 13)), at(24, 12))
    // 7.375 days from 4 AM to the new reset; 2 points were used before the old one.
    held = record(held, week(1, at(31, 13)), at(24, 14))
    expect(near(markAt(held, 5, at(24, 14)))).toBe(near(95 / (7 + 9 / 24) - 2))
  })

  test('a reset nobody reported yet counts too', async () => {
    let held = record({}, week(80, at(24, 13)), at(24, 9))
    held = record(held, week(82, at(24, 13)), at(24, 12))
    const now = current(held, at(24, 14))
    expect(now.weekly?.percent).toBe(0)
    // Its new reset time is unknown, so it counts as a full week.
    expect(near(markAt(now, 5, at(24, 14)))).toBe(near(95 / 7 - 2))
  })
})

test('a point of jitter between sessions is no reset, and an ended window is ignored', async () => {
  let held: Ledger = record({}, week(30), at(24, 9))
  held = record(held, week(36), at(24, 10))
  held = record(held, week(35), at(24, 10))
  const mark = 30 + 65 / (6 + 20 / 24)
  expect(near(markAt(held, 5, at(24, 10)))).toBe(near(mark))
  expect(record(held, week(99, at(24, 0)), at(24, 11))).toEqual(held)
  // The reset time drifting later without a drop is the same week: the day still began at 30.
  expect(record(held, week(37, at(31, 0) + 5 * HOUR), at(24, 12)).day?.start).toBe(30)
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

test('the 5-hour mark moves evenly through the window, and is gone without a reset time', async () => {
  const limit = { percent: 10, resetsAt: at(24, 14) }
  expect(paceAt(limit, at(24, 9))).toBe(0)
  expect(paceAt(limit, at(24, 11))).toBe(40)
  expect(paceAt(limit, at(24, 15))).toBe(100)
  expect(paceAt({ percent: 0, resetsAt: null }, at(24, 11))).toBe(null)
})

test('a session keeps its most tokens and the limit at that moment, and drops out after 7 days', async () => {
  let peaks: Peaks = notePeak({}, 'a', 250_000, 300_000, at(24, 9))
  peaks = notePeak(peaks, 'a', 40_000, 400_000, at(24, 12)) // raised, then compacted
  peaks = noteCompaction(peaks, 'a', at(24, 12))
  peaks = notePeak(peaks, 'b', 310_000, 400_000, at(24, 12))
  expect(peaks.a).toEqual({ tokens: 250_000, window: 300_000, limit: 400_000, raised: true, compactions: 1, at: at(24, 12) })
  const old = { ...peaks, old: { peak: 90, at: at(24, 12) } } as Peaks
  expect(historyOf(old, at(24, 13))).toEqual({ counts: [0, 0, 1, 1], raised: 1, compacted: 1 })
  expect(historyOf(peaks, at(31, 13)).counts).toEqual([0, 0, 0, 0])
  expect(Object.keys(notePeak(peaks, 'c', 1, 300_000, at(31, 13)))).toEqual(['c'])
  expect(summary(historyOf({}, at(24, 13)))).toBe('No sessions counted in the last 7 days.')
})

test('the pie has a slice for each stage that has sessions', async () => {
  expect(pie([0, 0, 0, 0])).toContain('fill-opacity')
  expect(pie([3, 0, 0, 0])).toContain('<circle')
  expect(pie([14, 6, 3, 1]).match(/<path/g)?.length).toBe(4)
})
