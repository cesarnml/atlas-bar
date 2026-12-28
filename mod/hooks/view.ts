import type { SessionContextBreakdown } from 'claude-code'

import type { Segment, View } from '../types'
import { historyOf } from './history'
import type { Peaks } from './history'
import { current, markAt, paceAt } from './limits'
import type { Ledger, Limit } from './limits'

export const BLUE = '#3D6DB5'
const GRAY = '#7A7A7A'
// The colours of the app's own context panel, which tells the parts apart by hue and leaves the rest gray.
const COLORS: Record<string, string> = {
  messages: BLUE,
  mcp_tools: '#B0532C',
  system_tools: '#3B8068',
}
const BUFFER = '#8A8A8A66'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export const short = (n: number) => {
  if (n < 1000) return `${Math.round(n)}`
  const thousands = Math.round(n / 1000)
  if (thousands < 1000) return `${thousands}K`
  return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`
}

const clockTime = (at: number) => {
  const d = new Date(at)
  const hours = d.getHours()
  return `${hours % 12 || 12}:${`${d.getMinutes()}`.padStart(2, '0')} ${hours < 12 ? 'AM' : 'PM'}`
}

/** A time today reads as the time, one on another day as the date. */
export const resetLabel = (limit: Limit, now: number, isAlwaysTime = false) => {
  if (limit.resetsAt === null) return ''
  const d = new Date(limit.resetsAt)
  const isToday = d.toDateString() === new Date(now).toDateString()
  return isAlwaysTime || isToday ? clockTime(limit.resetsAt) : `${MONTHS[d.getMonth()]} ${d.getDate()}`
}

/** Whole percents that add up to the rounded total, so rounding each part can't stretch the bar. */
export const segmentsOf = (parts: { color: string; tokens: number }[], max: number): Segment[] => {
  let sum = 0
  let drawn = 0
  const out: Segment[] = []
  for (const { color, tokens } of parts) {
    sum += tokens
    const end = max > 0 ? Math.min(100, Math.round((sum / max) * 100)) : 0
    const width = end - drawn
    drawn = end
    if (width <= 0) continue
    const last = out.at(-1)
    if (last?.color === color) last.width += width
    else out.push({ color, width })
  }
  return out
}

const contextOf = (b: SessionContextBreakdown): View['context'] => {
  const shown = b.categories.filter(c => c.kind === 'used' || c.kind === 'buffer')
  const parts = shown.map(c => ({
    color: c.kind === 'buffer' ? BUFFER : (COLORS[c.id ?? ''] ?? GRAY),
    tokens: c.tokens,
  }))
  // The panel's order: the coloured parts it lists first, then gray, then the buffer.
  const rank = (color: string) => [...Object.values(COLORS), GRAY, BUFFER].indexOf(color)
  parts.sort((x, y) => rank(x.color) - rank(y.color))
  return {
    percent: Math.round(b.percentage),
    tokens: `${short(b.totalTokens)} / ${short(b.rawMaxTokens)}`,
    segments: segmentsOf(parts, b.rawMaxTokens),
  }
}

export const viewOf = (b: SessionContextBreakdown | undefined, held: Ledger, reserve: number, peaks: Peaks, now: number): View => {
  const ledger = current(held, now)
  const { fiveHour, weekly } = ledger
  return {
    context: b ? contextOf(b) : null,
    fiveHour: fiveHour ? { percent: Math.round(fiveHour.percent), reset: resetLabel(fiveHour, now, true), mark: paceAt(fiveHour, now) } : null,
    weekly: weekly
      ? { percent: Math.round(weekly.percent), reset: resetLabel(weekly, now), mark: markAt(ledger, reserve, now) }
      : null,
    reserve,
    history: historyOf(peaks, now),
  }
}
