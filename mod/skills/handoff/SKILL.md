---
name: handoff
description: Write a handoff document so a new session can pick up this work. Use when Atlas Bar says the context is nearly full, or when the user asks for a handoff.
allowed-tools: Write(docs/handoffs/**), Edit(docs/handoffs/**), Read(docs/handoffs/**), Bash(date *), Bash(git status *)
---

# Handoff

Write one markdown file that lets a new session continue this work. Whoever reads it has seen none of this conversation.

Nobody may be at the keyboard, so ask no questions. Work from what you already know: every extra tool call rereads the whole conversation, and the context is nearly full.

1. Run exactly `date +%Y-%m-%d-%H%M; git status --short --branch`. Outside a git repository the second half fails, which is fine.
2. Write `docs/handoffs/<that date and time>-<slug>.md` under the project root with the Write tool. The slug is two to five lowercase words naming the work, joined by hyphens. If this session already wrote or started from a handoff for the same work, update that file instead.
3. Give the file's path and one sentence on what it covers. Don't commit it.

Finished work gets a handoff too, since the next task usually builds on it. Only when the session changed and decided nothing, say so in one sentence and write no file.

Use these headings, and leave out any that would be empty:

- **Goal**: what the user wants, in their terms.
- **Status**: what is done, half done and not started.
- **Decisions**: each choice and its reason, including what the user ruled out.
- **Dead ends**: what was tried and didn't work.
- **Files**: the paths that matter, and why.
- **Verification**: the commands that check the work, and their last result.
- **Next steps**: in order, the first specific enough to start at once.
- **Open questions**: what only the user can answer.

Give exact paths, commands and error texts. Include any instructions the user gave about how to work. Leave out passwords, keys and tokens.
