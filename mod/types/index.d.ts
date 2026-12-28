/** One coloured stretch of a bar, in whole percent of its width. */
export type Segment = { color: string; width: number }

/** What the row shows, ready to draw. */
export type View = {
  context: { percent: number; tokens: string; segments: Segment[] } | null
  fiveHour: { percent: number; reset: string; mark: number | null } | null
  weekly: { percent: number; reset: string; mark: number | null } | null
  /** Points of the weekly limit kept out of the daily shares: 0, 5 or 10. */
  reserve: number
  /** Sessions of the last 7 days by the fullest their context got, one count per Atlas stage. */
  history: number[]
}

declare module 'claude-code' {
  interface PluginState {
    'atlas-bar': { view: View | null; isFolded: boolean; isHidden: boolean; isUnsent: boolean }
  }
}
