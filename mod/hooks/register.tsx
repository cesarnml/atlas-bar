import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, SessionContextBreakdown, SessionRateLimit } from 'claude-code'

import type { Segment } from '../types'
import { atlas, POSES } from './atlas'
import { HANDOFF_SKILL, isFlat, isHandoffFile, noteOf, stepsOf } from './handoff'
import { footnoteOf, historyIn, historyOf, linesOf, noteCompaction, notePeak, pie, summary } from './history'
import type { Peaks } from './history'
import { hand, PIG } from './icons'
import { record } from './limits'
import type { Ledger, Limit } from './limits'
import { BLUE, viewOf } from './view'

const view = atom({ plugin: 'atlas-bar', key: 'view' } as const, null)
const isFolded = atom({ plugin: 'atlas-bar', key: 'isFolded' } as const, false)
const isHidden = atom({ plugin: 'atlas-bar', key: 'isHidden' } as const, false)
const isUnsent = atom({ plugin: 'atlas-bar', key: 'isUnsent' } as const, false)

const isHandoffOn = atom({ plugin: 'atlas-bar', key: 'isHandoffOn' } as const, false)
// How far this session's handoff has come. It starts over when the context is no longer heavy.
const handoff = atom({ plugin: 'atlas-bar', key: 'handoff' } as const, 'none')

const LEDGER = 'limits' // in the store every session shares, so they all show the newest figures
const TICK_MS = 60_000
const REFRESH_MS = 3_000
const WORKING_MS = 10_000 // how often a long turn is measured while it runs
const SETTLE_MS = 1_000 // for the emptied context to be in place after a compact or a clear
// Below these widths (in columns) the reset times go first, then the token counts.
// The New session screen shows neither at any width: its prompt panel is narrower than a session's.
const RESETS_FIT = 68
const TOKENS_FIT = 56
const PEAKS = 'peaks' // in the store every session shares
const RESERVE = 'reserve' // in the store every session shares
const RESERVES = [0, 5, 10]
const DEFAULT_RESERVE = 5

// The button is drawn whole, frame included: the app pads a Box that has a border, which made it twice the row's height.
// No lit picture on hover: the app shows one as a card floating above the row.
// Chevrons pointing in collapse, pointing out expand. The greys read on light and dark.
const BUTTON_PX = 22
const BUTTON_SPACES = 3 // about 4.4 px each, plus the app's padding: as wide as the picture
const ATLAS_PX = 22
const PIE_PX = 96 // in the transcript
const square = (paths: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 22 22" fill="none" stroke-linecap="round" stroke-linejoin="round"><rect x="0.5" y="0.5" width="21" height="21" rx="5.5" fill="#808080" fill-opacity="0.2" stroke="#808080" stroke-opacity="0.6"/><path stroke="#8c8c8c" stroke-width="1.5" d="${paths}"/></svg>`
const COLLAPSE = square('M7.5 5.5 11 9 14.5 5.5M7.5 16.5 11 13 14.5 16.5')
const EXPAND = square('M7.5 8.5 11 5 14.5 8.5M7.5 13.5 11 17 14.5 13.5')
const FOLDED = 'folded' // in the store every session shares: they all have the same sidebar
const HIDDEN = 'hidden' // in the store every session shares: hidden in one, it is hidden in all
const HANDOFF = 'handoff' // in the store every session shares: on in one, it is on in all
const COMMAND = 'atlasbar'
const HELPER_MS = 60_000 // the first press may have to compile it
const FOLDING_MS = 8_000 // as long as the helper lives
/** What went wrong, by the helper's exit code. */
const TROUBLE: Record<number, string> = {
  2: 'To fold the sidebar, turn on Claude in System Settings › Privacy & Security › Accessibility.',
  3: 'Open the sidebar to use this button.',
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
  await change<Ledger>($, LEDGER, (held, now) => record(held, reading, now))
}

let breakdown: SessionContextBreakdown | undefined
let measuredAt = -Infinity
let hasHadTurn = false
let isCounted = false // has this conversation had a turn? `/clear` starts another
let isOnDesktop = false
let isWorking = false
let hasAtlas = true
let hasFold = false
let windowSetting: string | undefined
let foldingUntil = 0
let tick: { cancel: () => void } | undefined

/** Adds to what every session reads. Another may write in between: then read again and add to what it wrote. */
async function change<T>($: EngineInterface, key: string, add: (held: T, now: number) => T) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const held = await $.store.get(key, { isVersioned: true })
    const before = (held.value ?? {}) as T
    const after = add(before, await $.clock.now())
    if (JSON.stringify(after) === JSON.stringify(before)) return
    if ((await $.store.set(key, after, { ifVersion: held.version })).isSet) return
  }
}

/** Draws again only when something the row shows has changed. */
async function redraw($: EngineInterface) {
  const ledger = ((await $.store.get(LEDGER)) ?? {}) as Ledger
  const stored = await $.store.get(RESERVE)
  const reserve = typeof stored === 'number' && RESERVES.includes(stored) ? stored : DEFAULT_RESERVE
  const next = viewOf(breakdown, ledger, reserve, ((await $.store.get(PEAKS)) ?? {}) as Peaks, await $.clock.now())
  if (JSON.stringify(next) !== JSON.stringify(await read($, view))) await update($, view, () => next)
  if (hasFold) await refold($)
  await rehide($)
  await rehand($)
}

async function setReserve($: EngineInterface, value: number) {
  await $.store.set(RESERVE, value)
  await redraw($)
}

/** Hides or shows the row if `/atlasbar` was run, here or in another session. */
async function rehide($: EngineInterface) {
  const now = (await $.store.get(HIDDEN)) === true
  if (now !== (await read($, isHidden))) await update($, isHidden, () => now)
}

/** Draws the hand as it was set, here or in another session. */
async function rehand($: EngineInterface) {
  const now = (await $.store.get(HANDOFF)) === true
  if (now !== (await read($, isHandoffOn))) await update($, isHandoffOn, () => now)
}

async function toggleHandoff($: EngineInterface) {
  const isOn = !(await read($, isHandoffOn))
  await $.store.set(HANDOFF, isOn)
  await update($, isHandoffOn, () => isOn)
  $.ui.toast(isOn ? 'Handoffs are on. When Atlas drops flat, Claude writes a handoff for your next session.' : 'Handoffs are off.')
}

/** Is a handoff wanted now? Never while the row is hidden: nobody would see the switch that asked for it. */
async function isHandoffDue($: EngineInterface) {
  if (!isOnDesktop || !isFlat((await read($, view))?.context?.percent)) return false
  return (await $.store.get(HANDOFF)) === true && (await $.store.get(HIDDEN)) !== true
}

/** For a turn that called no tool, so there was nothing for the note to go with. */
async function handOff($: EngineInterface) {
  if (isWorking || !(await isHandoffDue($))) return
  if ((await read($, handoff)) !== 'none') return
  await update($, handoff, () => 'asked' as const)
  try {
    await $.command.run({ command: HANDOFF_SKILL })
  } catch {
    $.ui.toast(`The handoff didn't start. Type /${HANDOFF_SKILL} to write it.`)
  }
}

/** `/atlasbar`: hides the row if it shows here, otherwise shows it. */
async function toggle($: EngineInterface) {
  const hide = !(await read($, isHidden))
  await $.store.set(HIDDEN, hide)
  await update($, isHidden, () => hide)
  return hide ? `Atlas Bar is hidden. Type /${COMMAND} to show it again.` : 'Atlas Bar is showing.'
}

/** `summary` is estimated locally: no request, no tokens. */
async function measure($: EngineInterface, isForced = false, every = REFRESH_MS) {
  const now = await $.clock.now()
  if (isForced || now - measuredAt >= every) {
    measuredAt = now
    breakdown = (await $.session.usage({ breakdown: 'summary' })).context.breakdown ?? breakdown
  }
  if (isCounted && breakdown) {
    const id = await $.session.id()
    const { totalTokens, rawMaxTokens } = breakdown
    await change<Peaks>($, PEAKS, (held, at) => notePeak(held, id, totalTokens, rawMaxTokens, at))
  }
  await redraw($)
  if (!isFlat((await read($, view))?.context?.percent) && (await read($, handoff)) !== 'none') await update($, handoff, () => 'none' as const)
}

/** The minute's round. Measures again only if the auto-compact limit was changed, in this session or another. */
async function look($: EngineInterface) {
  const setting = JSON.stringify([await $.settings.read({ key: 'modelSettings' }), await $.settings.read({ key: 'autoCompactWindow' })])
  const hasChanged = windowSetting !== undefined && setting !== windowSetting
  windowSetting = setting
  await (hasChanged ? measure($, true) : redraw($))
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
  // A second press would undo the first. This runs out by itself, so a press that hangs can't block the button.
  const now = await $.clock.now()
  if (now < foldingUntil) return
  foldingUntil = now + FOLDING_MS
  try {
    const exitCode = await helper($)
    if (exitCode !== 0) $.ui.toast(TROUBLE[exitCode] ?? "The sidebar didn't fold. Try again.")
  } catch {
    $.ui.toast("The sidebar didn't fold. Try again.")
  } finally {
    foldingUntil = 0
  }
}

/**
 * Types the history command for the person to send. A mod isn't asked to answer a command it runs
 * itself, so only one they send can print in the transcript.
 */
async function offerHistory($: EngineInterface) {
  const command = `/${COMMAND} history`
  const draft = (await $.prompt.read()).text
  if (draft === command) return
  const isFilled = draft.trim() === '' && (await $.prompt.fill({ text: command })).isFilled
  $.ui.toast(isFilled ? 'Press Enter to see your session history.' : `To see your session history, send ${command} on its own.`)
}

/** The clock moves the day, the resets and what other sessions reported. Nothing runs where nothing is drawn. */
async function begin($: EngineInterface) {
  isOnDesktop = true
  await rehide($)
  tick?.cancel()
  tick = $.clock.every(TICK_MS, () => void look($).catch(() => {}))
  // Never on a timer: a folder opened by hand can leave the icon behind, but a press always looks first.
  if (hasFold) void helper($, '--look').catch(() => {})
  const sent = hasHadTurn ? undefined : await $.session.messages({ last: 1 }).catch(() => undefined)
  // Asked again: the first prompt may have gone out while the messages were read.
  await update($, isUnsent, () => !hasHadTurn && Array.isArray(sent) && sent.length === 0)
  await measure($, true)
  await look($)
}

export const register: Register = (on, options) => {
  hasAtlas = options.atlas !== false
  hasFold = options.sidebarButton === true

  on('session.start', async ($, e, next) => {
    // Immediate: it answers while Claude works, and never waits for the turn to end.
    await $.command.register({ name: COMMAND, description: 'Show or hide Atlas Bar, or print the session history', argumentHint: '[history]', immediate: true }).catch(() => {})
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
    isCounted = true
    if (e.agentId === undefined) isWorking = true
    if (isOnDesktop) void update($, isUnsent, () => false).catch(() => {})
    return next(e)
  })

  on('session.measure', ($, e, next) => {
    // Before its first turn a session only knows old limits, maybe days old, so those aren't kept.
    void report($, hasHadTurn ? e.rateLimits : []).catch(() => {})
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    const completed = await next(e)
    if (e.agentId !== undefined) return completed
    isWorking = false
    if (isOnDesktop) void measure($, true).catch(() => {})
    // Not after a turn that was stopped or failed. And not from in here: the turn isn't over yet.
    if (isOnDesktop && e.reason === 'answer') $.clock.after(SETTLE_MS, () => void handOff($).catch(() => {}))
    return completed
  })

  on('tool.call', async ($, e, next) => {
    const ran = await next(e)
    if (!isOnDesktop || e.agentId !== undefined || ran.deny !== undefined) return ran
    try {
      if ((e.tool === 'Write' || e.tool === 'Edit') && ran.isError !== true && isHandoffFile(e.file_path)) {
        if (isFlat((await read($, view))?.context?.percent)) await update($, handoff, () => 'written' as const)
        return ran
      }
      // A long turn can go from light to full without ending. Not waited for: the next call sees it.
      void measure($, false, WORKING_MS).catch(() => {})
      if (!(await isHandoffDue($))) return ran
      const steps = stepsOf(await $.fs.read(`${$.plugin.root}/skills/handoff/SKILL.md`))
      // Several calls can end at once, and only one should carry the note.
      let isFirst = false
      await update($, handoff, stage => {
        isFirst = stage === 'none'
        return isFirst ? ('asked' as const) : stage
      })
      return isFirst ? { ...ran, context: [...(ran.context ?? []), noteOf(steps)] } : ran
    } catch {
      return ran // whatever goes wrong here, the tool's result stands
    }
  })

  on('session.compact', async ($, e, next) => {
    // The fullest it gets is just before.
    if (isOnDesktop) await measure($, true).catch(() => {})
    const compacted = await next(e)
    // A precompute only prepares one, and a skipped or a subagent's compaction isn't this session's.
    if (isOnDesktop && e.agentId === undefined && e.trigger !== 'precompute' && !('skip' in compacted && compacted.skip)) {
      const id = await $.session.id()
      await change<Peaks>($, PEAKS, (held, at) => noteCompaction(held, id, at)).catch(() => {})
    }
    if (isOnDesktop) $.clock.after(SETTLE_MS, () => void measure($, true).catch(() => {}))
    return compacted
  })

  // Both change how much fits. The limit menu in the app runs the first.
  for (const command of ['autocompact', 'model']) {
    on('command.run', { command }, async ($, e, next) => {
      const ran = await next(e)
      if (isOnDesktop) $.clock.after(SETTLE_MS, () => void measure($, true).catch(() => {}))
      return ran
    })
  }

  // For the person alone: Claude has no use for it.
  on('command.run', { command: COMMAND }, async ($, e) => {
    const text = e.args.trim() === 'history' ? summary((await read($, view))?.history ?? historyOf({}, 0)) : await toggle($)
    return { text, isTextDisplayOnly: true as const }
  })

  on('ui.render', { component: 'CommandOutput' }, async ($, e, next) => {
    if (e.surface !== 'desktop' || e.props.command !== COMMAND) return next(e)
    const printed = historyIn(e.props.text)
    if (!printed) return next(e)
    const { counts } = printed
    const { Box, Text, Svg } = $.ui.resolve(e)
    return (
      <Box flexDirection="column" gap={1}>
        <Text bold>Atlas Bar · last 7 days</Text>
        <Box flexDirection="row" alignItems="center" gap={3}>
          <Box flexShrink={0}>
            <Svg source={pie(counts)} alt="" width={PIE_PX} height={PIE_PX} />
          </Box>
          <Box flexDirection="column" gap={0.5}>
            {linesOf(counts).map((line, i) => (
              <Box flexDirection="row" alignItems="center" gap={1}>
                <Box width={1} height={0.7} backgroundColor={POSES[i]!.fill} />
                <Text>{line}</Text>
              </Box>
            ))}
          </Box>
        </Box>
        <Text dimColor>{footnoteOf(printed)}</Text>
      </Box>
    )
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.surface !== 'desktop' || e.props.hasSurvey) return next(e)
    const shown = await read($, view)
    if (!shown || (await read($, isHidden))) return next(e)

    const { Box, Text, Button, Select, Svg } = $.ui.resolve(e)
    const columns = e.props.bodyColumns
    const folded = hasFold && (await read($, isFolded))
    const isHandingOff = await read($, isHandoffOn)
    const hasPage = (await read($, handoff)) === 'written'
    const { context, fiveHour, weekly, history } = shown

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
    const unsent = await read($, isUnsent)
    const hasTokens = !unsent && columns >= TOKENS_FIT
    const hasResets = !unsent && columns >= RESETS_FIT

    return (
      <Box flexDirection="row" width="100%" gap={1.5}>
        {hasAtlas && columns >= TOKENS_FIT ? (
          <Box flexShrink={0} alignSelf="center">
            <Svg source={atlas(context?.percent ?? 0)} alt="" width={ATLAS_PX} height={ATLAS_PX} />
          </Box>
        ) : null}
        {columns >= TOKENS_FIT ? (
          <Box key="history-area" flexShrink={0} alignSelf="center" alignItems="center" justifyContent="center">
            <Svg source={pie(history.counts)} alt="" width={ATLAS_PX} height={ATLAS_PX} />
            <Box position="absolute">
              <Button key="history" label="Session history" plain onPress={() => offerHistory($)}>
                <Text>{' '.repeat(BUTTON_SPACES)}</Text>
              </Button>
            </Box>
          </Box>
        ) : null}
        {section('Context', context?.percent, hasTokens ? (context?.tokens ?? '') : '', context?.segments ?? [])}
        {divider()}
        {section('5-hour limit', fiveHour?.percent, hasResets ? (fiveHour?.reset ?? '') : '', solid(fiveHour?.percent), fiveHour?.mark ?? null)}
        {divider()}
        {section('Weekly limit', weekly?.percent, hasResets ? (weekly?.reset ?? '') : '', solid(weekly?.percent), weekly?.mark ?? null)}
        {columns >= TOKENS_FIT ? divider() : null}
        {columns >= TOKENS_FIT ? (
          <Box key="reserve-area" flexShrink={0} alignSelf="center" flexDirection="row" alignItems="center" gap={0.5}>
            <Svg source={PIG} alt="Reserve" width={BUTTON_PX} height={BUTTON_PX} />
            <Box position="absolute" top={-2} left={0} display="none" hover={{ display: 'flex' }}>
              <Text size="footnote">Reserve</Text>
            </Box>
            <Select
              key="reserve"
              value={`${shown.reserve}`}
              options={RESERVES.map(r => ({ value: `${r}`, label: `${r}%` }))}
              onSelect={value => void setReserve($, Number(value))}
            />
          </Box>
        ) : null}
        {columns >= TOKENS_FIT ? (
          <Box key="handoff-area" flexShrink={0} alignSelf="center" alignItems="center" justifyContent="center">
            <Svg source={hand(isHandingOff, hasPage)} alt="" width={BUTTON_PX} height={BUTTON_PX} />
            <Box position="absolute">
              <Button key="handoff" label={isHandingOff ? 'Turn off automatic handoffs' : 'Turn on automatic handoffs'} plain onPress={() => toggleHandoff($)}>
                <Text>{' '.repeat(BUTTON_SPACES)}</Text>
              </Button>
            </Box>
          </Box>
        ) : null}
        {hasFold ? (
          // The button lies over its picture and out of the flow, so it can't make the row taller.
          // It holds spaces, not a clear picture: the New session screen drew its label over the row instead of one.
          <Box key="fold-area" flexShrink={0} alignSelf="center" alignItems="center" justifyContent="center">
            <Svg source={folded ? EXPAND : COLLAPSE} alt="" width={BUTTON_PX} height={BUTTON_PX} />
            <Box position="absolute">
              <Button key="fold" label={folded ? 'Expand all projects' : 'Collapse all projects'} plain onPress={() => fold($)}>
                <Text>{' '.repeat(BUTTON_SPACES)}</Text>
              </Button>
            </Box>
          </Box>
        ) : null}
      </Box>
    )
  })
}
