// Notices and the ODD phase (roadmap 1.9, 1.10; docs/decisions/m1-notices.md).
// - prompt.submit: a prompt that is not Vernier's own resets the per-prompt counters.
// - tool.call (main conversation): refuse a commit adding conflict markers;
//   after a tool, attach the exploration budget, context backstop and commit
//   slice notices as context the model reads after the result.
// - turn.complete (main conversation): clear the ODD phase status line; when
//   the prompt changed something, its answer declares a high-risk item and no
//   verifier was attempted, queue
//   one reminder as the next prompt. (classic.* hooks of a user-tier mod are
//   skipped by cc-plugin-sec-default, so classic.Stop cannot do this.)
import {
  commitDirectory,
  commitSliceReport,
  commitPlan,
  conflictMarkerRefusal,
  backstopCrossing,
  filesAddingConflictMarkers,
  isChange,
  isGitCommitCommand,
  isLookup,
  newPromptState,
  recordLookup,
  settleReminder,
} from './notices.js'

export let prompt = newPromptState()
let backstopArmed = true

// The admission hook calls this for every verifier launch, admitted or not.
export function noteVerifierAttempt() {
  prompt.verifierAttempted = true
}

function gitIn($, cwd) {
  return async (args) => {
    const r = await $.process.run(['git', ...args], { cwd, timeoutMs: 5_000 }).catch(() => undefined)
    return r && r.exitCode === 0 && !r.isStdoutTruncated ? r.stdout.trim() : undefined
  }
}

// Conflict markers the commit would record; fails open on git errors and on
// commands whose staging it cannot predict.
async function conflictFiles($, command, cwd) {
  const plan = commitPlan(command)
  if (!plan) return []
  const git = gitIn($, commitDirectory(command, cwd))
  const diff = ['-U0', '--no-color', '--no-ext-diff', '--no-renames']
  const staged = (await git(['diff', '--cached', ...diff])) ?? ''
  const worktree = plan.whole
    ? ((await git(['diff', 'HEAD', ...diff])) ?? '')
    : plan.paths.length
      ? ((await git(['diff', 'HEAD', ...diff, '--', ...plan.paths])) ?? '')
      : ''
  return [...new Set([...filesAddingConflictMarkers(staged), ...filesAddingConflictMarkers(worktree)])]
}

async function afterTool($, e, next) {
  if (e.agentId !== undefined) return next(e)
  const command = e.tool === 'Bash' && typeof e.command === 'string' ? e.command : undefined
  const isCommit = command !== undefined && isGitCommitCommand(command)
  const cwd = isCommit ? await $.session.cwd() : undefined
  if (isCommit) {
    const files = await conflictFiles($, command, cwd)
    if (files.length) return { deny: conflictMarkerRefusal(files) }
  }

  const result = await next(e)
  if (result.deny || result.isError) return result
  if (isChange(e.tool, e)) prompt.changed = true

  const notices = []
  if (isLookup(e.tool, e)) {
    const notice = recordLookup(prompt, result.text)
    if (notice) notices.push(notice)
  }
  if (isCommit && !e.run_in_background) {
    const slice = await commitSliceReport(gitIn($, commitDirectory(command, cwd)))
    if (slice) notices.push(slice)
  }
  const usage = await $.session.usage().catch(() => undefined)
  const crossing = backstopCrossing(backstopArmed, usage?.context)
  backstopArmed = crossing.armed
  if (crossing.notice) notices.push(crossing.notice)

  return notices.length ? { ...result, context: [...(result.context ?? []), ...notices] } : result
}

export function installNotices(on) {
  on('prompt.submit', async ($, e, next) => {
    if (e.origin?.kind !== 'plugin') prompt = newPromptState()
    return next(e)
  })

  on('tool.call', afterTool)

  on('turn.complete', async ($, e, next) => {
    const result = await next(e)
    if (e.agentId !== undefined) return result
    $.ui.status(undefined)
    const reminder = e.reason === 'answer' ? settleReminder(prompt, e.answer) : undefined
    // Not awaited: the prompt enters once the session is idle, after this hook.
    if (reminder) $.prompt.submit({ text: reminder }).catch(() => $.ui.log('vernier: could not queue the verification reminder'))
    return result
  })
}
