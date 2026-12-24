# Usage Bar

One slim row above the prompt in the Claude desktop app's Code tab. It shows how full your context is, how much of the 5-hour limit and the weekly limit you have used, and when each resets.

- **Context** is split into the colours of Claude's own context panel, measured against the size at which your session compacts.
- **5-hour limit** and **Weekly limit** show the newest figures any of your sessions on this computer has seen.
- **The mark on the weekly bar** is where today's share of the week ends: 18 points past wherever the meter stood when your day began, Monday to Friday. A day runs from 4 AM to 4 AM. If the week resets during the day, the mark moves to what is left of the share.

On a narrow window the reset times go first, then the token counts.

## Install

In a terminal:

```bash
claude plugin marketplace add cesarnml/usage-bar
```

```bash
claude plugin install usage-bar@usage-bar
```

Then start a new session in the desktop app. The two limits appear after Claude's first reply. They need a Claude subscription.

## Setting

`dailyShare` (18 by default) is how many points of the weekly limit one working day may use. 0 turns the mark off.

## What it reads and keeps

It asks Claude Code for the session's usage figures, estimated on your computer, so it costs no tokens. It makes no network calls, runs no programs and doesn't read your messages or files. It keeps the last limits it saw in its own plugin storage.

It draws nothing in the terminal.

## Development

```bash
claude plugin validate mod
```

```bash
claude plugin test mod
```

MIT licensed.
