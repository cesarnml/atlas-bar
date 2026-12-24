// The plan limits as last reported to any session, and how much of the week today has used.
// Pure: register.tsx reads the clock and the store.

export type Limit = { percent: number; resetsAt: number | null }
/** `start`: the weekly meter when the day began. `carried`: used today before a weekly reset. */
export type Day = { key: string; start: number; carried: number }
export type Ledger = { fiveHour?: Limit; weekly?: Limit; day?: Day }

const HOUR = 3_600_000
// A day runs from 4 AM, so work past midnight still counts as the evening before.
const DAY_STARTS_AT = 4 * HOUR
// Sessions reporting at the same time can differ by a point; a bigger drop is a real reset.
const JITTER = 5

const dayOf = (now: number) => new Date(now - DAY_STARTS_AT)
export const dayKey = (now: number) => {
  const d = dayOf(now)
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`
}
export const isWorkday = (now: number) => {
  const day = dayOf(now).getDay()
  return day >= 1 && day <= 5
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

/** Where today's share ends on the weekly bar, 0 to 100, or null for no mark. */
export const markAt = (ledger: Ledger, share: number, now: number): number | null => {
  if (!(share > 0) || !ledger.weekly || !isWorkday(now)) return null
  const day = ledger.day?.key === dayKey(now) ? ledger.day : { start: ledger.weekly.percent, carried: 0 }
  return Math.min(100, day.start + Math.max(0, share - day.carried))
}
