import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, SessionContextBreakdown, SessionRateLimit } from 'claude-code'

import type { Segment } from '../types'
import { record } from './limits'
import type { Ledger, Limit } from './limits'
import { BLUE, viewOf } from './view'

const view = atom({ plugin: 'usage-bar', key: 'view' } as const, null)
const isFolded = atom({ plugin: 'usage-bar', key: 'isFolded' } as const, false)

const LEDGER = 'limits' // in the store every session shares, so they all show the newest figures
const TICK_MS = 60_000
const REFRESH_MS = 3_000
const SETTLE_MS = 1_000 // for the emptied context to be in place after a compact or a clear
// Below these widths (in columns) the reset times go first, then the token counts.
const RESETS_FIT = 68
const TOKENS_FIT = 56

// Chevrons pointing in collapse, pointing out expand. The grey reads on light and dark. The icon is most of the
// button's size, margin included, so the square around it comes out square.
const ICON_PX = 26
const icon = (paths: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 26 26" fill="none" stroke="#8c8c8c" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="${paths}"/></svg>`
const COLLAPSE = icon('M9 6.5 13 10.5 17 6.5M9 19.5 13 15.5 17 19.5')
const EXPAND = icon('M9 10.5 13 6.5 17 10.5M9 15.5 13 19.5 17 15.5')
const FOLDED = 'folded' // in the store every session shares: they all have the same sidebar
const HELPER_MS = 60_000 // the first press may have to compile it
/** What went wrong, by the helper's exit code. */
const TROUBLE: Record<number, string> = {
  2: 'To fold the sidebar, turn on Claude in System Settings › Privacy & Security › Accessibility.',
  3: 'Open the sidebar first, then press the button again.',
  4: "The sidebar button needs Apple's command line tools. Run xcode-select --install in Terminal.",
}

const limitOf = (limits: readonly SessionRateLimit[], kind: string): Limit | undefined => {
  const found = limits.find(l => l.kind === kind)
  if (!found) return undefined
  const at = found.resetsAt ? Date.parse(found.resetsAt) : NaN
  return { percent: Math.min(100, Math.max(0, found.percentUsed)), resetsAt: Number.isNaN(at) ? null : at }
}

async function keep($: EngineInterface, limits: readonly SessionRateLimit[]) {
  const reading = { fiveHour: limitOf(limits, 'five_hour'), weekly: limitOf(limits, 'seven_day') }
  if (!reading.fiveHour && !reading.weekly) return
  // Another session may write in between: then read again and add this reading to what it wrote.
  for (let attempt = 0; attempt < 4; attempt++) {
    const held = await $.store.get(LEDGER, { isVersioned: true })
    const before = (held.value ?? {}) as Ledger
    const after = record(before, reading, await $.clock.now())
    if (JSON.stringify(after) === JSON.stringify(before)) return
    if ((await $.store.set(LEDGER, after, { ifVersion: held.version })).isSet) return
  }
}

let share = 18
let breakdown: SessionContextBreakdown | undefined
let measuredAt = -Infinity
let hasHadTurn = false
let isOnDesktop = false
let hasFold = false
let isFolding = false
let tick: { cancel: () => void } | undefined

/** Draws again only when something the row shows has changed. */
async function redraw($: EngineInterface) {
  const ledger = ((await $.store.get(LEDGER)) ?? {}) as Ledger
  const next = viewOf(breakdown, ledger, share, await $.clock.now())
  if (JSON.stringify(next) !== JSON.stringify(await read($, view))) await update($, view, () => next)
  if (hasFold) await refold($)
}

/** `summary` is estimated locally: no request, no tokens. */
async function measure($: EngineInterface, isForced = false) {
  const now = await $.clock.now()
  if (isForced || now - measuredAt >= REFRESH_MS) {
    measuredAt = now
    breakdown = (await $.session.usage({ breakdown: 'summary' })).context.breakdown ?? breakdown
  }
  await redraw($)
}

/** Keeps a turn's limits, when there are any to keep, and draws. */
async function report($: EngineInterface, limits: readonly SessionRateLimit[]) {
  if (limits.length > 0) await keep($, limits)
  if (isOnDesktop) await measure($)
}

/** Runs the helper and keeps how it says the sidebar is. Resolves its exit code. */
async function helper($: EngineInterface, ...args: string[]) {
  const { exitCode, stdout } = await $.process.run(['/bin/sh', `${$.plugin.root}/helper/sidebar.sh`, ...args], { timeoutMs: HELPER_MS })
  if (exitCode === 0) {
    await $.store.set(FOLDED, stdout.trim() === 'closed')
    await refold($)
  }
  return exitCode
}

/** Draws the other icon if the sidebar was folded, here or in another session. */
async function refold($: EngineInterface) {
  const now = (await $.store.get(FOLDED)) === true
  if (now !== (await read($, isFolded))) await update($, isFolded, () => now)
}

/** Collapses the whole sidebar if any of it is open, otherwise expands it all. */
async function fold($: EngineInterface) {
  if (isFolding) return // a second press would undo the first
  isFolding = true
  try {
    const exitCode = await helper($)
    if (exitCode !== 0) $.ui.toast(TROUBLE[exitCode] ?? "The sidebar didn't fold. Try again.")
  } catch {
    $.ui.toast("The sidebar didn't fold. Try again.")
  } finally {
    isFolding = false
  }
}

/** The clock moves the day, the resets and what other sessions reported. Nothing runs where nothing is drawn. */
async function begin($: EngineInterface) {
  isOnDesktop = true
  tick?.cancel()
  tick = $.clock.every(TICK_MS, () => void redraw($).catch(() => {}))
  // Never on a timer: a folder opened by hand can leave the icon behind, but a press always looks first.
  if (hasFold) void helper($, '--look').catch(() => {})
  await measure($, true)
}

export const register: Register = (on, options) => {
  const asked = Number(options.dailyShare ?? 18)
  share = Number.isFinite(asked) ? asked : 18
  hasFold = options.sidebarButton === true

  on('session.start', async ($, e, next) => {
    const started = await next(e)
    if ((await $.session.surfaces()).includes('desktop')) void begin($).catch(() => {})
    return started
  })

  on('session.attach', { surface: 'desktop' }, async ($, e, next) => {
    const attached = await next(e)
    void begin($).catch(() => {})
    return attached
  })

  on('turn.start', ($, e, next) => {
    hasHadTurn = true
    return next(e)
  })

  on('session.measure', ($, e, next) => {
    // Before its first turn a session only knows old limits, maybe days old, so those aren't kept.
    void report($, hasHadTurn ? e.rateLimits : []).catch(() => {})
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    const completed = await next(e)
    if (e.agentId === undefined && isOnDesktop) void measure($, true).catch(() => {})
    return completed
  })

  on('session.compact', async ($, e, next) => {
    const compacted = await next(e)
    if (isOnDesktop) $.clock.after(SETTLE_MS, () => void measure($, true).catch(() => {}))
    return compacted
  })

  // `/clear` ends the conversation and starts the next one without a `session.start`.
  on('session.end', { reason: 'clear' }, async ($, e, next) => {
    if (isOnDesktop) $.clock.after(SETTLE_MS, () => void measure($, true).catch(() => {}))
    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.surface !== 'desktop' || e.props.hasSurvey) return next(e)
    const shown = await read($, view)
    if (!shown) return next(e)

    const { Box, Text, Button, Svg } = $.ui.resolve(e)
    const columns = e.props.bodyColumns
    const folded = hasFold && (await read($, isFolded))
    const { context, fiveHour, weekly } = shown

    const section = (label: string, percent: number | undefined, detail: string, parts: Segment[], mark: number | null = null) => (
      <Box flexDirection="column" flexGrow={1} width="30%" gap={0.15}>
        <Box flexDirection="row" justifyContent="space-between" gap={1}>
          <Text size="footnote" wrap="truncate">{label}</Text>
          <Text size="footnote" tabular>{percent === undefined ? '–' : `${percent}%`}</Text>
          {detail ? <Text size="footnote" dimColor tabular wrap="truncate">{detail}</Text> : null}
        </Box>
        <Box flexDirection="row" width="100%" height={0.3} backgroundColor="promptBorder">
          {parts.map(p => <Box width={`${p.width}%`} height="100%" backgroundColor={p.color} />)}
          {mark === null ? null : (
            <Box position="absolute" top={0} left={0} width="100%" height={0.3} flexDirection="row">
              <Box width={`${Math.min(99, Math.round(mark))}%`} />
              <Box width={0.25} height="100%" backgroundColor="text" />
            </Box>
          )}
        </Box>
      </Box>
    )
    const solid = (percent = 0): Segment[] => (percent > 0 ? [{ color: BLUE, width: percent }] : [])
    const divider = () => <Box width={0.1} backgroundColor="promptBorder" />
    const hasResets = columns >= RESETS_FIT

    return (
      <Box flexDirection="row" width="100%" gap={1.5}>
        {section('Context', context?.percent, columns >= TOKENS_FIT ? (context?.tokens ?? '') : '', context?.segments ?? [])}
        {divider()}
        {section('5-hour limit', fiveHour?.percent, hasResets ? (fiveHour?.reset ?? '') : '', solid(fiveHour?.percent))}
        {divider()}
        {section('Weekly limit', weekly?.percent, hasResets ? (weekly?.reset ?? '') : '', solid(weekly?.percent), weekly?.mark ?? null)}
        {hasFold ? (
          <Box key="fold-area" flexShrink={0} alignSelf="center">
            <Button key="fold" label={folded ? 'Expand all projects' : 'Collapse all projects'} plain onPress={() => fold($)}>
              <Box borderStyle="round" borderColor="promptBorder" backgroundColor="userMessageBackground" hover={{ borderColor: 'text', backgroundColor: 'promptBorder' }}>
                <Svg source={folded ? EXPAND : COLLAPSE} alt="" width={ICON_PX} height={ICON_PX} />
              </Box>
            </Button>
          </Box>
        ) : null}
      </Box>
    )
  })
}
