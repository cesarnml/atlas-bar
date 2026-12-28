// How heavy each session of the last 7 days got, in tokens, as a pie in Atlas's four colours.
// Tokens, not percent: the auto-compact limit changes from task to task, and percents of different limits don't compare.
import { POSES } from './atlas'

/** By session id. */
export type Peaks = Record<
  string,
  {
    /** The most tokens its context held. */
    tokens?: number
    /** The auto-compact limit at that moment. */
    window?: number
    /** The auto-compact limit as last seen. */
    limit?: number
    /** The limit went up while it ran. */
    raised?: boolean
    compactions?: number
    at: number
  }
>

/** What the pie and its lines show: sessions per band, and how many of them needed help. */
export type History = { counts: number[]; raised: number; compacted: number }

const WINDOW = 7 * 24 * 3_600_000
const BANDS = [
  { from: 0, label: 'Under 100K' },
  { from: 100_000, label: '100–200K' },
  { from: 200_000, label: '200–300K' },
  { from: 300_000, label: '300K or more' },
]

const recent = (peaks: Peaks, now: number) => Object.entries(peaks).filter(([, p]) => now - p.at < WINDOW)
const keep = (peaks: Peaks, id: string, entry: Peaks[string], now: number): Peaks => ({ ...Object.fromEntries(recent(peaks, now)), [id]: entry })

export const notePeak = (peaks: Peaks, id: string, tokens: number, limit: number, now: number): Peaks => {
  const held = peaks[id]
  const isHigher = tokens > (held?.tokens ?? -1)
  // A fresh time once an hour is enough, and saves writing on every measure.
  if (held && !isHigher && held.limit === limit && now - held.at < 3_600_000) return peaks
  return keep(peaks, id, {
    ...held,
    tokens: isHigher ? tokens : held!.tokens,
    window: isHigher ? limit : held!.window,
    limit,
    raised: held?.raised || (held?.limit !== undefined && limit > held.limit),
    at: now,
  }, now)
}

export const noteCompaction = (peaks: Peaks, id: string, now: number): Peaks => {
  const held = peaks[id]
  return held ? keep(peaks, id, { ...held, compactions: (held.compactions ?? 0) + 1, at: now }, now) : peaks
}

export const historyOf = (peaks: Peaks, now: number): History => {
  const history = { counts: BANDS.map(() => 0), raised: 0, compacted: 0 }
  for (const [, p] of recent(peaks, now)) {
    if (p.tokens === undefined) continue // saved as a percent by an older version
    history.counts[BANDS.findLastIndex(b => p.tokens! >= b.from)]! += 1
    if (p.raised) history.raised += 1
    if (p.compactions) history.compacted += 1
  }
  return history
}

/** One line per band: its sessions, and their share of all of them. */
export const linesOf = (counts: number[]) => {
  const total = counts.reduce((a, b) => a + b, 0)
  return counts.map((n, i) => `${BANDS[i]!.label}: ${n} ${n === 1 ? 'session' : 'sessions'}, ${total ? Math.round((n / total) * 100) : 0}%`)
}

export const footnoteOf = ({ raised, compacted }: History) => `Limit raised in ${raised}, compacted in ${compacted}`

/** The history as the transcript keeps it. It starts on a new line: the app puts "atlas-bar:" in front. */
export const summary = (history: History) =>
  history.counts.every(n => n === 0) ? 'No sessions counted in the last 7 days.' : `\n${linesOf(history.counts).join('\n')}\n${footnoteOf(history)}`

/** The numbers back out of a `summary`, so an old row keeps the ones it was printed with. */
export const historyIn = (text: string): History | undefined => {
  const counts = BANDS.map(b => new RegExp(`${b.label}: (\\d+)`).exec(text)?.[1])
  const foot = /Limit raised in (\d+), compacted in (\d+)/.exec(text)
  if (!foot || counts.some(n => n === undefined)) return undefined
  return { counts: counts.map(Number), raised: Number(foot[1]), compacted: Number(foot[2]) }
}

const R = 11
const point = (turn: number) => {
  const angle = 2 * Math.PI * turn
  return `${(R + R * Math.sin(angle)).toFixed(2)} ${(R - R * Math.cos(angle)).toFixed(2)}`
}

/** Clockwise from the top, lightest sessions first. A grey disc until something is counted. */
export const pie = (counts: number[]) => {
  const total = counts.reduce((a, b) => a + b, 0)
  let before = 0
  const slices = counts.map((n, i) => {
    if (n === 0) return ''
    const fill = POSES[i]!.fill
    if (n === total) return `<circle cx="${R}" cy="${R}" r="${R}" fill="${fill}"/>`
    const from = before / total
    before += n
    const to = before / total
    return `<path fill="${fill}" d="M${R} ${R}L${point(from)}A${R} ${R} 0 ${to - from > 0.5 ? 1 : 0} 1 ${point(to)}Z"/>`
  })
  const body = total === 0 ? `<circle cx="${R}" cy="${R}" r="${R}" fill="#808080" fill-opacity="0.28"/>` : slices.join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 22 22">${body}</svg>`
}
