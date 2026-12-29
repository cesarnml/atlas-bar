import { expect, mock, test } from 'claude-code/testing'

import { atlas } from '../hooks/atlas'
import { hand } from '../hooks/icons'

const now = new Date(2026, 11, 24, 8, 0).getTime()
const iso = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute).toISOString()
const limits = [
  { kind: 'five_hour', percentUsed: 43, resetsAt: iso(24, 9, 10) },
  { kind: 'seven_day', percentUsed: 12, resetsAt: iso(31, 0) },
]
const row = (id: string, name: string, tokens: number, kind = 'used') => ({ id, name, tokens, kind, color: 'inactive', isDeferred: kind === 'deferred' })
const breakdown = {
  categories: [
    row('system_prompt', 'System prompt', 12_500),
    row('mcp_tools', 'MCP tools', 24_700),
    row('messages', 'Messages', 250_000),
    row('mcp_tools_deferred', 'MCP tools (deferred)', 213_000, 'deferred'),
    row('autocompact_buffer', 'Autocompact buffer', 33_000, 'buffer'),
    row('free_space', 'Free space', 79_800, 'free'),
  ],
  totalTokens: 287_200,
  rawMaxTokens: 400_000,
  percentage: 72,
}
const BAND = (columns: number) =>
  ({
    plugin: 'atlas-bar',
    component: 'AbovePrompt',
    props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 20, bodyColumns: columns, scroll: { offset: 0, bodyRows: 20 }, view: {} },
  }) as const

const world = { breakdown, modelSettings: {} as Record<string, unknown>, messages: [{ role: 'user', text: 'hi' }] as unknown[], ran: [] as string[] }
const begin = async ($: any, on: any, stored: Record<string, unknown> = {}) => {
  const clock = mock.clock(on, { now })
  mock.store(on, stored)
  on('session.start', (_: unknown, e: any) => ({ cwd: e.cwd }))
  on('session.usage', () => ({ value: { startedAt: now, context: { window: 1_000_000, breakdown: world.breakdown }, rateLimits: limits } }))
  on('session.measure', (_: unknown, e: any) => ({ changed: e.changed }))
  on('command.register', () => ({ value: {} }))
  on('session.messages', () => ({ value: world.messages }))
  on('settings.read', () => ({ value: { modelSettings: world.modelSettings } }))
  on('command.run', (_: unknown, e: any) => { world.ran.push(e.command); return { text: '' } })
  on('session.id', () => ({ value: 'here' }))
  on('session.surfaces', () => ({ value: ['desktop'] }))
  on('session.compact', (_: unknown, e: any) => ({ messages: e.messages }))
  on('turn.start', (_: unknown, e: any) => ({ turnId: e.turnId }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: false })
  await clock.settle()
  return clock
}
const measured = { context: { window: 1_000_000 }, rateLimits: limits, changed: ['rateLimits'] }
const texts = async (ui: any) => (await ui.findAll({ type: 'Text' })).map((t: any) => t.text).filter((t: string) => t.trim() !== '' && t !== 'Reserve') // a button over a picture holds spaces, and the pig's name shows only on hover

test('shows context, both limits and their resets once a turn reports them', async ($: any, on: any) => {
  const clock = await begin($, on)
  await $.turn.start({ turnId: 't', prompt: 'hi' })
  await $.session.measure(measured)
  await clock.settle()
  const ui = await $.ui.mount({ ...BAND(120), surface: 'desktop' })
  expect(await texts(ui)).toEqual(['Context', '72%', '287K / 400K', '5-hour limit', '43%', '9:10 AM', 'Weekly limit', '12%', 'Dec 31'])
  await ui.unmount()

  const narrow = await $.ui.mount({ ...BAND(50), surface: 'desktop' })
  expect(await texts(narrow)).toEqual(['Context', '72%', '5-hour limit', '43%', 'Weekly limit', '12%'])
  await narrow.unmount()
})

test('the New session screen shows names and percentages only, until the first prompt goes out', async ($: any, on: any) => {
  world.messages = []
  const clock = await begin($, on)
  world.messages = [{ role: 'user', text: 'hi' }]
  const ui = await $.ui.mount({ ...BAND(120), surface: 'desktop' })
  expect(await texts(ui)).toEqual(['Context', '72%', '5-hour limit', '–', 'Weekly limit', '–'])
  await $.turn.start({ turnId: 't', prompt: 'hi' })
  await $.session.measure(measured)
  await clock.settle()
  expect(await texts(ui)).toEqual(['Context', '72%', '287K / 400K', '5-hour limit', '43%', '9:10 AM', 'Weekly limit', '12%', 'Dec 31'])
  await ui.unmount()
})

test('/atlasbar hides the row, then shows it again', async ($: any, on: any) => {
  const clock = await begin($, on)
  const ui = await $.ui.mount({ ...BAND(120), surface: 'desktop' })
  const isShown = async () => (await texts(ui)).includes('Context')
  expect(await isShown()).toBe(true)
  expect((await $.command.run({ command: 'atlasbar', args: '' })).text).toBe('Atlas Bar is hidden. Type /atlasbar to show it again.')
  expect(await isShown()).toBe(false)
  await clock.advance(60_000)
  expect(await isShown()).toBe(false) // it was kept, so the minute's round doesn't bring it back
  expect((await $.command.run({ command: 'atlasbar', args: '' })).text).toBe('Atlas Bar is showing.')
  expect(await isShown()).toBe(true)
  await ui.unmount()
})

test('hidden in another session, the row stays hidden in this one', async ($: any, on: any) => {
  await begin($, on, { hidden: true })
  const ui = await $.ui.mount({ ...BAND(120), surface: 'desktop' })
  expect(await texts(ui)).not.toContain('Context')
  await $.command.run({ command: 'atlasbar', args: '' })
  expect(await texts(ui)).toContain('Context')
  await ui.unmount()
})

test('limits read before the first turn may be old, so they are not kept', async ($: any, on: any) => {
  const clock = await begin($, on)
  await $.session.measure(measured)
  await clock.settle()
  const ui = await $.ui.mount({ ...BAND(120), surface: 'desktop' })
  expect(await texts(ui)).toEqual(['Context', '72%', '287K / 400K', '5-hour limit', '–', 'Weekly limit', '–'])
  await ui.unmount()
})

test('the row follows the clock on its own: a limit past its reset is empty', async ($: any, on: any) => {
  const clock = await begin($, on)
  await $.turn.start({ turnId: 't', prompt: 'hi' })
  await $.session.measure(measured)
  await clock.advance(2 * 3_600_000)
  const ui = await $.ui.mount({ ...BAND(120), surface: 'desktop' })
  expect(await texts(ui)).toEqual(['Context', '72%', '287K / 400K', '5-hour limit', '0%', 'Weekly limit', '12%', 'Dec 31'])
  await ui.unmount()
})

test('compacting updates the context without waiting for a reply', async ($: any, on: any) => {
  const clock = await begin($, on)
  world.breakdown = { ...breakdown, totalTokens: 40_000, percentage: 10 }
  await $.session.compact({ trigger: 'manual', messages: [{ role: 'user', text: 'hi', toolUses: [] }] })
  await clock.advance(2_000)
  const ui = await $.ui.mount({ ...BAND(120), surface: 'desktop' })
  expect((await texts(ui)).slice(0, 3)).toEqual(['Context', '10%', '40K / 400K'])
  world.breakdown = breakdown
  await ui.unmount()
})

test('the sidebar button is there only when it is turned on', async ($: any, on: any) => {
  const ran: string[][] = []
  on('process.run', (_: unknown, e: any) => { ran.push([...e.argv]); return { value: { exitCode: 0, stdout: '', stderr: '' } } })
  await begin($, on)
  const ui = await $.ui.mount({ ...BAND(120), surface: 'desktop' })
  expect((await ui.findAll({ type: 'Button' })).map((b: any) => b.props.label)).toEqual(['Session history', 'Turn on automatic handoffs'])
  expect(ran).toEqual([])
  await ui.unmount()
})

test('the sidebar button runs the helper, and says what is wrong when it cannot', { options: { sidebarButton: true } }, async ($: any, on: any) => {
  const ran: string[] = []
  const toasts: string[] = []
  let exitCode = 0
  let stdout = 'open\n'
  on('process.run', (_: unknown, e: any) => {
    ran.push(e.argv.slice(1).join(' ').replace(/^.*\/helper\//, ''))
    return { value: { exitCode, stdout, stderr: '' } }
  })
  on('ui.toast', (_: unknown, e: any) => { toasts.push(e.text); return { value: undefined } })
  await begin($, on)
  const ui = await $.ui.mount({ ...BAND(50), surface: 'desktop' })
  const label = async () => (await ui.find({ key: 'fold' })).props.label
  expect(await label()).toBe('Collapse all projects')
  stdout = 'closed\n'
  await ui.press({ key: 'fold' })
  expect(ran).toEqual(['sidebar.sh --look', 'sidebar.sh'])
  expect(await label()).toBe('Expand all projects')
  expect(toasts).toEqual([])
  exitCode = 3
  await ui.press({ key: 'fold' })
  expect(toasts).toEqual(['Open the sidebar to use this button.'])
  expect(await label()).toBe('Expand all projects')
  exitCode = 0 // the sidebar is open again
  stdout = 'open\n'
  await ui.press({ key: 'fold' })
  expect(await label()).toBe('Collapse all projects')
  await ui.unmount()
})

test('a new auto-compact limit shows without waiting for a turn', async ($: any, on: any) => {
  const clock = await begin($, on)
  const ui = await $.ui.mount({ ...BAND(120), surface: 'desktop' })
  const limit = async () => (await texts(ui)).slice(1, 3)
  expect(await limit()).toEqual(['72%', '287K / 400K'])

  world.breakdown = { ...breakdown, rawMaxTokens: 500_000, percentage: 57 }
  await $.command.run({ command: 'autocompact', args: '500000' })
  await clock.advance(1_000)
  expect(await limit()).toEqual(['57%', '287K / 500K'])

  world.breakdown = { ...breakdown, rawMaxTokens: 300_000, percentage: 96 }
  await clock.advance(60_000)
  expect(await limit()).toEqual(['57%', '287K / 500K']) // nothing says it changed, so it isn't measured
  world.modelSettings = { some: { autoCompactWindow: 300_000 } } // set in another session
  await clock.advance(60_000)
  expect(await limit()).toEqual(['96%', '287K / 300K'])
  world.breakdown = breakdown
  world.modelSettings = {}
  await ui.unmount()
})

test('Atlas carries a globe that fills with the context, unless he is turned off or there is no room', async ($: any, on: any) => {
  await begin($, on)
  const drawn = async (columns: number) => {
    const ui = await $.ui.mount({ ...BAND(columns), surface: 'desktop' })
    const count = (await ui.findAll({ type: 'Svg' })).length
    await ui.unmount()
    return count
  }
  expect(await drawn(120)).toBe(4) // Atlas, the pie, the pig and the hand
  expect(await drawn(50)).toBe(0)
  const globe = (percent: number) => /<rect[^>]* y="([^"]+)"[^>]* fill="([^"]+)"/.exec(atlas(percent))?.slice(1)
  expect(globe(0)).toEqual(['13.00', '#4C9A63'])
  expect(globe(130)).toEqual(['6.40', '#D9642F'])
})

test('Atlas sinks in four steps, and only at those', () => {
  const pose = (percent: number) => atlas(percent).split('<g ')[1]
  const steps = [0, 29, 30, 59, 60, 84, 85, 100].map(pose)
  expect(new Set(steps).size).toBe(4)
  for (const i of [0, 2, 4, 6]) expect(steps[i]).toBe(steps[i + 1])
})

test('Atlas can be turned off', { options: { atlas: false } }, async ($: any, on: any) => {
  await begin($, on)
  const ui = await $.ui.mount({ ...BAND(120), surface: 'desktop' })
  expect((await ui.findAll({ type: 'Svg' })).length).toBe(3) // the pie, the pig and the hand
  await ui.unmount()
})

test('the reserve starts at 5%, and a pick is kept and moves the mark', async ($: any, on: any) => {
  const clock = await begin($, on)
  await $.turn.start({ turnId: 't', prompt: 'hi' })
  await $.session.measure(measured)
  await clock.settle()
  const ui = await $.ui.mount({ ...BAND(120), surface: 'desktop' })
  const picked = async () => (await ui.find({ key: 'reserve' })).props.value
  // The box before the line is what pushes it along the bar.
  const mark = async () => {
    const boxes = await ui.findAll({ type: 'Box' })
    return boxes[boxes.findLastIndex((b: any) => b.props.width === 0.25) - 1].props.width
  }
  expect(await picked()).toBe('5')
  expect(await mark()).toBe('24%')
  await ui.select({ key: 'reserve', value: '10' })
  await clock.settle()
  expect(await picked()).toBe('10')
  expect(await mark()).toBe('23%')
  await ui.unmount()
})

test('a reserve picked in another session is used here', async ($: any, on: any) => {
  await begin($, on, { reserve: 0 })
  const ui = await $.ui.mount({ ...BAND(120), surface: 'desktop' })
  expect((await ui.find({ key: 'reserve' })).props.value).toBe('0')
  await ui.unmount()
})

test('the pie counts the fullest each session got, and a press types the command that prints it', async ($: any, on: any) => {
  const old = { tokens: 350_000, at: now - 8 * 24 * 3_600_000 }
  let draft = ''
  const toasts: string[] = []
  on('prompt.read', () => ({ value: { text: draft, cursor: draft.length } }))
  on('prompt.fill', (_: unknown, e: any) => { draft = e.text; return { isFilled: true, text: draft, cursor: draft.length } })
  on('ui.toast', (_: unknown, e: any) => { toasts.push(e.text); return { value: undefined } })
  await begin($, on, { peaks: { other: { tokens: 150_000, raised: true, at: now }, old } })
  const printed = (await $.command.run({ command: 'atlasbar', args: 'history' })).text
  const lines = ['Under 100K: 0 sessions, 0%', '100–200K: 1 session, 100%', '200–300K: 0 sessions, 0%', '300K or more: 0 sessions, 0%', 'Limit raised in 1, compacted in 0']
  expect(printed).toBe(`\n${lines.join('\n')}`)

  const row = await $.ui.mount({ plugin: 'atlas-bar', component: 'CommandOutput', props: { command: 'atlasbar', args: 'history', text: `atlas-bar: ${printed}`, isErrored: false }, surface: 'desktop' })
  expect(await texts(row)).toEqual(['Atlas Bar · last 7 days', ...lines])
  expect((await row.findAll({ type: 'Svg' })).length).toBe(1)
  await row.unmount()

  const ui = await $.ui.mount({ ...BAND(120), surface: 'desktop' })
  expect(await texts(ui)).toContain('Context') // printing it doesn't hide the row
  await ui.press({ key: 'history' })
  expect(draft).toBe('/atlasbar history')
  draft = 'half a thought'
  await ui.press({ key: 'history' })
  expect(draft).toBe('half a thought')
  expect(toasts).toEqual(['Press Enter to see your session history.', 'To see your session history, send /atlasbar history on its own.'])
  await ui.unmount()
})

test('a compaction and a raised limit show up under the chart', async ($: any, on: any) => {
  const clock = await begin($, on)
  await $.turn.start({ turnId: 't', prompt: 'hi' })
  await $.session.compact({ trigger: 'auto', messages: [{ role: 'user', text: 'hi', toolUses: [] }] })
  world.breakdown = { ...breakdown, rawMaxTokens: 500_000 }
  await $.command.run({ command: 'autocompact', args: '500000' })
  await clock.advance(2_000)
  expect((await $.command.run({ command: 'atlasbar', args: 'history' })).text).toContain('200–300K: 1 session, 100%')
  expect((await $.command.run({ command: 'atlasbar', args: 'history' })).text).toContain('Limit raised in 1, compacted in 1')
  world.breakdown = breakdown
})

const heavy = { ...breakdown, totalTokens: 350_000, percentage: 88 }
const handoffs = () => world.ran.filter(c => c === 'atlas-bar:handoff')
const FILE = '/work/docs/handoffs/2026-12-24-0800-the-work.md'
/** A session with Atlas flat, and what it ran and was told. */
const beginHeavy = async ($: any, on: any, stored: Record<string, unknown> = { handoff: true }) => {
  world.breakdown = heavy
  world.ran = []
  on('tool.call', () => ({ result: {}, text: 'ok' }))
  on('turn.complete', (_: unknown, e: any) => ({ text: e.answer }))
  on('fs.read', () => ({ value: '---\nname: handoff\n---\n\n# Handoff\n\nThe steps.\n' }))
  on('ui.toast', () => ({ value: undefined }))
  const clock = await begin($, on, stored)
  const call = async (input: any = { tool: 'Bash', command: 'ls' }) => (await $.tool.call(input)).context ?? []
  const start = () => $.turn.start({ turnId: 't', prompt: 'hi' })
  const complete = async (reason = 'answer') => {
    await $.turn.complete({ turnId: 't', answer: 'done', reason })
    await clock.advance(2_000)
  }
  return { clock, call, start, complete }
}
const picture = async (ui: any) => {
  const pictures = await ui.findAll({ type: 'Svg' })
  return pictures.at(-1).props.source
}

test('the hand turns handoffs on and off, and they start off', async ($: any, on: any) => {
  const toasts: string[] = []
  on('ui.toast', (_: unknown, e: any) => { toasts.push(e.text); return { value: undefined } })
  await begin($, on)
  const ui = await $.ui.mount({ ...BAND(120), surface: 'desktop' })
  expect(await picture(ui)).toBe(hand(false, false))
  await ui.press({ key: 'handoff' })
  expect(await picture(ui)).toBe(hand(true, false))
  await ui.press({ key: 'handoff' })
  expect(await picture(ui)).toBe(hand(false, false))
  expect(toasts).toEqual(['Handoffs are on. When Atlas drops flat, Claude writes a handoff for your next session.', 'Handoffs are off.'])
  await ui.unmount()
})

test('Claude is told once when Atlas is flat, and the hand holds the page once it is written', async ($: any, on: any) => {
  const { call, start, complete } = await beginHeavy($, on)
  await start()
  const told = await call()
  expect(told.length).toBe(1)
  expect(told[0]).toContain('Atlas Bar')
  expect(told[0].endsWith('How to write it:\n\n# Handoff\n\nThe steps.')).toBe(true)
  expect(await call()).toEqual([])
  const ui = await $.ui.mount({ ...BAND(120), surface: 'desktop' })
  await call({ tool: 'Write', file_path: '/work/notes.md', content: '' })
  expect(await picture(ui)).toBe(hand(true, false))
  await call({ tool: 'Write', file_path: FILE, content: '' })
  expect(await picture(ui)).toBe(hand(true, true))
  await complete()
  expect(handoffs()).toEqual([])
  world.breakdown = breakdown
  await ui.unmount()
})

test('a turn that ends without a handoff is followed by one, once', async ($: any, on: any) => {
  const { start, complete } = await beginHeavy($, on)
  await start()
  await complete('aborted')
  expect(handoffs()).toEqual([])
  await start()
  await complete()
  expect(handoffs()).toEqual(['atlas-bar:handoff'])
  await start()
  await complete()
  expect(handoffs().length).toBe(1)
  world.breakdown = breakdown
})

test('a prompt sent right after the turn goes first', async ($: any, on: any) => {
  const { clock, start } = await beginHeavy($, on)
  await start()
  await $.turn.complete({ turnId: 't', answer: 'done', reason: 'answer' })
  await start()
  await clock.advance(2_000)
  expect(handoffs()).toEqual([])
  world.breakdown = breakdown
})

test('once the session has compacted, the next time he drops asks again', async ($: any, on: any) => {
  const { clock, call, start } = await beginHeavy($, on)
  await start()
  expect((await call()).length).toBe(1)
  world.breakdown = { ...breakdown, totalTokens: 40_000, percentage: 10 }
  await $.session.compact({ trigger: 'auto', messages: [{ role: 'user', text: 'hi', toolUses: [] }] })
  await clock.advance(2_000)
  expect(await call()).toEqual([])
  world.breakdown = heavy
  await clock.advance(20_000)
  await call() // measures again
  await clock.settle()
  expect((await call()).length).toBe(1)
  world.breakdown = breakdown
})

for (const [when, stored, weight] of [
  ['it is off', {}, heavy],
  ['the row is hidden', { handoff: true, hidden: true }, heavy],
  ['he is only kneeling', { handoff: true }, { ...breakdown, percentage: 84 }],
] as const) {
  test(`no handoff while ${when}`, async ($: any, on: any) => {
    const { clock, call, start, complete } = await beginHeavy($, on, stored)
    world.breakdown = weight
    await clock.advance(20_000)
    await $.command.run({ command: 'model', args: '' }) // measures
    await clock.advance(2_000)
    await start()
    expect(await call()).toEqual([])
    await complete()
    expect(handoffs()).toEqual([])
    world.breakdown = breakdown
  })
}
