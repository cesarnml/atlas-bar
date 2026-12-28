# Atlas Bar

![Atlas standing, bent over, kneeling, then flat on the ground under his globe as the context fills up](assets/atlas.svg)

A usage bar for Claude: one slim row above the prompt in the Claude desktop app's Code tab. It shows how full your context is, how much of the 5-hour limit and the weekly limit you have used, and when each resets.

![Atlas Bar above the prompt: context at 59%, the 5-hour limit at 15% and the weekly limit at 55%](assets/screenshot.webp)

- **Atlas** carries your context. His globe fills up with it, and he sinks under the weight: he stands until 30%, then bends over, kneels at 60% and lies flat from 85%. The globe is green while he stands, blue when he bends, yellow when he kneels and orange when he's flat. When the session compacts, he gets back up.
- **The pie** beside him counts your sessions of the last 7 days by the most tokens their context held, in the same four colours: under 100K, 100 to 200K, 200 to 300K, and 300K or more. It counts tokens, not percent, so changing the auto-compact limit doesn't move the numbers. Under the lines it says in how many sessions you raised the limit and how many compacted. Click it and press Enter, or type `/atlasbar history`, to print the pie and its numbers in the conversation. It counts from when you install this version.
- **Context** is split into the colours of Claude's own context panel, measured against the size at which your session compacts. Change that size and the bar follows.
- **5-hour limit** and **Weekly limit** show the newest figures any of your sessions on this computer has seen.
- **The mark on the 5-hour bar** is how much of the 5 hours has passed. A bar past it means you are using the limit faster than it lasts.
- **The mark on the weekly bar** is where today's share of the week ends. Atlas Bar takes what was left when your day began, sets the reserve aside, and spreads the rest evenly over the days until the reset, weekends included. A day runs from 4 AM to 4 AM, and the reset day counts as the part of it before the reset.
- **Reserve** is how much of the weekly limit to keep out of the daily shares: 0%, 5% or 10%, starting at 5%. It's there for work you don't want blocked, such as scheduled jobs. It only moves the mark, and nothing stops you going past it.

On a narrow window the reset times go first, then the token counts, Atlas, the pie and the reserve picker. The New session screen shows only the percentages, until you send your first message.

## Install

In a terminal:

```bash
claude plugin marketplace add cesarnml/atlas-bar
```

```bash
claude plugin install atlas-bar@atlas-bar
```

Then start a new session in the desktop app. The two limits appear after Claude's first reply. They need a Claude subscription.

## Show or hide it

Type `/atlasbar` to hide Atlas Bar, and again to bring it back. It stays that way in new sessions. Other open sessions follow within a minute.

## Settings

`atlas` (on by default) shows Atlas. Off leaves only the bars.

`sidebarButton` (off by default, macOS only) adds a button at the right end of the row. If any project in the sidebar is open, it collapses them all. If they are all closed, it expands them all. The arrows show which one is next: pointing in collapses, pointing out expands. If you open or close a project by hand the arrows can be out of date, but the button still does the right thing. It needs two things:

- Apple's command line tools: run `xcode-select --install` in a terminal.
- Claude turned on in System Settings › Privacy & Security › Accessibility.

## What it reads and keeps

It asks Claude Code for the session's usage figures, estimated on your computer, so it costs no tokens. It makes no network calls and doesn't read your files. When it starts, it asks for the session's latest message, only to check whether there is one yet, and keeps nothing from it. It reads your auto-compact setting to notice when you change it. It keeps the last limits it saw, for each session of the last 7 days (its id, the most tokens its context held, the auto-compact limit, whether you raised it and how often it compacted), your reserve, whether the sidebar was collapsed and whether Atlas Bar is hidden, in its own plugin storage.

Mods can't reach the sidebar, so the sidebar button runs a small program that presses the project headers through macOS Accessibility. Its source is in `mod/helper`. It is compiled on your Mac and kept in `~/Library/Caches/atlas-bar`. With the button off, the mod runs no programs.

It draws nothing in the terminal.

## Development

```bash
claude plugin validate mod
```

```bash
claude plugin test mod
```

MIT licensed.
