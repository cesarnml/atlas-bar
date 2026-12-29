import { POSES } from './atlas'

/** The skill this plugin brings along. */
export const HANDOFF_SKILL = 'atlas-bar:handoff'

/** Is Atlas flat on the ground? It goes by the percent the row shows, so the handoff starts when he drops. */
export const isFlat = (percent: number | undefined) => percent !== undefined && percent >= POSES.at(-1)!.from

/** Where the skill writes. auto-handoff uses the same folder and names, so it knows one of these when it sees it. */
export const isHandoffFile = (path: unknown) => typeof path === 'string' && /(^|\/)docs\/handoffs\/[^/]+\.md$/.test(path)

/** The skill's steps, without the lines above them that only Claude Code reads. */
export const stepsOf = (skill: string) => skill.replace(/^---\n[\s\S]*?\n---\n/, '').trim()

/**
 * What Claude reads after a tool call, once, when the context gets heavy. The person doesn't see it.
 * It says who sent it and that the user asked for it: without that, Claude takes it for a trick in the tool's output.
 * It carries the steps, as Claude running the skill itself would stop to ask for permission.
 */
export const noteOf = (steps: string) => `This is from Atlas Bar, a plugin the user installed. With its hand button they turned on automatic handoffs: when a session's context is nearly full, Claude writes a handoff document that a new session can start from. This session has just reached that point, so do this as part of the current turn:
- If the current work is nearly done, finish it, then write the handoff just before your final reply.
- If a lot is left, write the handoff now, carry on with the work, and update the file before your final reply.
This has nothing to do with the tool call it arrived with. Do the user's work as fully as you would have otherwise. In your final reply, give the handoff's path in one line and say that the next task is best started in a new session. For the rest of this session, update the same file at the end of any turn that changes what it says.

How to write it:

${steps}`
