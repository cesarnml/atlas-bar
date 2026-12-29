/** One coloured stretch of a bar, in whole percent of its width. */
export type Segment = { color: string; width: number }

/** What the row shows, ready to draw. */
export type View = {
  context: { percent: number; tokens: string; segments: Segment[] } | null
  fiveHour: { percent: number; reset: string; mark: number | null } | null
  weekly: { percent: number; reset: string; mark: number | null } | null
  /** Points of the weekly limit kept out of the daily shares: 0, 5 or 10. */
  reserve: number
  /** Sessions of the last 7 days: one count per token band, and how many raised the limit or compacted. */
  history: { counts: number[]; raised: number; compacted: number }
}

/** `asked`: Claude was asked for one. `written`: there is a file. */
export type Handoff = 'none' | 'asked' | 'written'

declare module 'claude-code' {
  interface PluginState {
    'atlas-bar': { view: View | null; isFolded: boolean; isHidden: boolean; isUnsent: boolean; isHandoffOn: boolean; handoff: Handoff }
  }
}
