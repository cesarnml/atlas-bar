// The fullest each session's context got, over the last 7 days, as a pie in Atlas's four colours.
import { poseOf, POSES } from './atlas'

/** By session id: the highest context percent it reached, and when it was last seen. */
export type Peaks = Record<string, { peak: number; at: number }>

const WINDOW = 7 * 24 * 3_600_000

const recent = (peaks: Peaks, now: number) => Object.entries(peaks).filter(([, p]) => now - p.at < WINDOW)

export const notePeak = (peaks: Peaks, id: string, percent: number, now: number): Peaks => {
  const held = peaks[id]
  // A fresh time once an hour is enough, and saves writing on every measure.
  if (held && held.peak >= percent && now - held.at < 3_600_000) return peaks
  return { ...Object.fromEntries(recent(peaks, now)), [id]: { peak: Math.max(percent, held?.peak ?? 0), at: now } }
}

/** How many sessions peaked in each of Atlas's four stages. */
export const countsOf = (peaks: Peaks, now: number) => {
  const counts = POSES.map(() => 0)
  for (const [, p] of recent(peaks, now)) counts[POSES.indexOf(poseOf(p.peak))]! += 1
  return counts
}

export const summary = (counts: number[]) => {
  if (counts.every(n => n === 0)) return 'No sessions counted in the last 7 days.'
  const ranges = POSES.map((p, i) => {
    const next = POSES[i + 1]
    if (!next) return `at ${p.from}% or more`
    return p.from === 0 ? `under ${next.from}%` : `at ${p.from}–${next.from - 1}%`
  })
  return `Sessions in the last 7 days, by fullest context: ${counts.map((n, i) => `${n} ${ranges[i]}`).join(', ')}.`
}

const R = 11
const point = (turn: number) => {
  const angle = 2 * Math.PI * turn
  return `${(R + R * Math.sin(angle)).toFixed(2)} ${(R - R * Math.cos(angle)).toFixed(2)}`
}

/** Clockwise from the top, emptiest sessions first. A grey disc until something is counted. */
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
