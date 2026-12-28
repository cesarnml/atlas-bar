// The plan limits as last reported to any session, and how much of the week today has used.
// Pure: register.tsx reads the clock and the store.

export type Limit = { percent: number; resetsAt: number | null }
/** `start`: the weekly meter when the day began. `carried`: used today before a weekly reset. */
export type Day = { key: string; start: number; carried: number }
export type Ledger = { fiveHour?: Limit; weekly?: Limit; day?: Day }

const HOUR = 3_600_000
const DAY = 24 * HOUR
const FIVE_HOURS = 5 * HOUR
// A day runs from 4 AM, so work past midnight still counts as the evening before.
const DAY_STARTS_AT = 4 * HOUR
// Sessions reporting at the same time can differ by a point; a bigger drop is a real reset.
const JITTER = 5

const dayOf = (now: number) => new Date(now - DAY_STARTS_AT)
export const dayKey = (now: number) => {
  const d = dayOf(now)
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`
}
const isOlder = (next: Limit, held: Limit | undefined) =>
  !!held && held.resetsAt !== null && next.resetsAt !== null && next.resetsAt < held.resetsAt - HOUR

const hasReset = (held: Limit, next: Limit) => {
  const drop = held.percent - next.percent
  const isLater = held.resetsAt !== null && (next.resetsAt === null || next.resetsAt > held.resetsAt + HOUR)
  return drop > JITTER || (isLater && drop > 0)
}

const withWeekly = (ledger: Ledger, next: Limit, now: number): Ledger => {
  const { weekly: held, day } = ledger
  const key = dayKey(now)
  if (!day || day.key !== key) return { ...ledger, weekly: next, day: { key, start: next.percent, carried: 0 } }
  if (!held || !hasReset(held, next)) return { ...ledger, weekly: next }
  const carried = day.carried + Math.max(0, held.percent - day.start)
  return { ...ledger, weekly: next, day: { key, start: 0, carried } }
}

/** A reading fresh from a response. One from a window that has since ended is ignored. */
export const record = (ledger: Ledger, read: { fiveHour?: Limit; weekly?: Limit }, now: number): Ledger => {
  let next = ledger
  if (read.fiveHour && !isOlder(read.fiveHour, ledger.fiveHour)) next = { ...next, fiveHour: read.fiveHour }
  if (read.weekly && !isOlder(read.weekly, ledger.weekly)) next = withWeekly(next, read.weekly, now)
  return next
}

/** The ledger as it stands now: a window whose reset time has passed is empty again. */
export const current = (ledger: Ledger, now: number): Ledger => {
  const isOver = (l?: Limit) => !!l && l.resetsAt !== null && l.resetsAt <= now
  const empty: Limit = { percent: 0, resetsAt: null }
  let next = ledger
  if (isOver(next.fiveHour)) next = { ...next, fiveHour: empty }
  if (isOver(next.weekly)) next = withWeekly(next, empty, now)
  return next
}

/** Days from the start of today to the weekly reset; the reset day counts as the part of it before the reset. */
const daysLeft = (resetsAt: number | null, now: number) => {
  if (resetsAt === null) return 7
  const start = dayOf(now)
  start.setHours(0, 0, 0, 0)
  return Math.max(1, (resetsAt - (start.getTime() + DAY_STARTS_AT)) / DAY)
}

/**
 * Where today's share ends on the weekly bar, 0 to 100, or null without a weekly figure.
 * The share is what the day began with, less the reserve, spread evenly over the days left.
 */
export const markAt = (ledger: Ledger, reserve: number, now: number): number | null => {
  if (!ledger.weekly) return null
  const day = ledger.day?.key === dayKey(now) ? ledger.day : { start: ledger.weekly.percent, carried: 0 }
  const share = Math.max(0, 100 - reserve - day.start) / daysLeft(ledger.weekly.resetsAt, now)
  return Math.min(100, day.start + Math.max(0, share - day.carried))
}

/** How far through its 5 hours the window is, 0 to 100: where an even pace would have the bar. */
export const paceAt = (limit: Limit, now: number): number | null =>
  limit.resetsAt === null ? null : Math.min(100, Math.max(0, (1 - (limit.resetsAt - now) / FIVE_HOURS) * 100))
