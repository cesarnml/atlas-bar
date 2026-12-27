/** One coloured stretch of a bar, in whole percent of its width. */
export type Segment = { color: string; width: number }

/** What the row shows, ready to draw. */
export type View = {
  context: { percent: number; tokens: string; segments: Segment[] } | null
  fiveHour: { percent: number; reset: string } | null
  weekly: { percent: number; reset: string; mark: number | null } | null
}

declare module 'claude-code' {
  interface PluginState {
    'atlas-bar': { view: View | null; isFolded: boolean; isHidden: boolean; isUnsent: boolean }
  }
}
