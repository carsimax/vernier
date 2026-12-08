// Writer and verifier admission (roadmap 1.8; docs/decisions/m1-admission.md).
// - agent.spawn: refuse an odd-writer launch with no admissible reason or whose
//   surfaces overlap a running writer; refuse an odd-verifier launch that
//   declares no high-risk item. Claim the writer's surfaces while it runs.
// - agent.report: release the claim when the writer's run ends.
import {
  SURFACES_FIX,
  VERIFIER_REJECTION,
  WRITER_REJECTION,
  WriterRegistry,
  backstopReached,
  conflictMessage,
  declaredHighRiskItem,
  isParallelWriterBatch,
  parseAllowedEditSurfaces,
  specDocuments,
} from './admission.js'
import { withControlledEngineering } from './controlled.js'
import { noteVerifierAttempt } from './notices-guard.js'

export const writers = new WriterRegistry()
// Surfaces each writer was admitted with, so a resumed run that carries no
// section of its own keeps them.
const admitted = new Map()
let launches = 0
// The `controlled_engineering` option, read once at load.
let controlled = false

// Whether a `Spec:` line names a regular file under <cwd>/odd/tasks, symbolic
// links resolved on both sides.
async function namesExistingTask($, text, cwd) {
  const docs = specDocuments(text)
  if (!docs.length) return false
  const tasks = await $.fs.stat(`${cwd}/odd/tasks`, { resolve: true }).catch(() => undefined)
  if (tasks?.kind !== 'dir' || !tasks.realPath) return false
  for (const doc of docs) {
    const stat = await $.fs.stat(`${cwd}/${doc}`, { resolve: true }).catch(() => undefined)
    if (stat?.kind === 'file' && stat.realPath?.startsWith(`${tasks.realPath}/`)) return true
  }
  return false
}

// Only the main conversation has a context to protect.
async function pastBackstop($, e) {
  if (e.agentId !== undefined) return false
  const usage = await $.session.usage().catch(() => undefined)
  return backstopReached(usage?.context)
}

// The model's response in progress, per loop ('main' or a subagent's id). The
// engine starts an Agent call while the rest of the message is still being
// generated, so the batch is read from the finished response, not from the
// transcript.
const steps = new Map()
const loopKey = (agentId) => agentId ?? 'main'

async function* trackStep($, e, next) {
  let done
  steps.set(loopKey(e.agentId), new Promise((resolve) => { done = resolve }))
  try {
    const response = yield* next(e)
    done(response?.toolUses)
    return response
  } catch (error) {
    done(undefined)
    throw error
  }
}

// The tool calls of the message that holds this launch, once it is complete.
async function launchBatch(e) {
  return (await steps.get(loopKey(e.agentId))) ?? undefined
}

async function admitWriter($, e, next) {
  const resumed = e.resume?.agentId
  let surfaces = parseAllowedEditSurfaces(e.prompt)
  if (!surfaces.paths && resumed && admitted.has(resumed) && !/^## Allowed edit surfaces/im.test(e.prompt)) {
    surfaces = { paths: admitted.get(resumed) }
  }
  if (!surfaces.paths) return { deny: `Writer refused: ${surfaces.problem} ${SURFACES_FIX}` }

  const cwd = e.cwd ?? (await $.session.cwd())
  const reason =
    (resumed && admitted.has(resumed)) ||
    (await namesExistingTask($, e.prompt, cwd)) ||
    (await pastBackstop($, e)) ||
    isParallelWriterBatch(await launchBatch(e), e.subagentType)
  if (!reason) return { deny: WRITER_REJECTION }

  // No await between the check and the claim: writers launched together are
  // checked one after another against each other's claims.
  const conflicts = writers.conflicts(cwd, surfaces.paths, resumed)
  if (conflicts.length) return { deny: conflictMessage(conflicts) }
  const key = resumed ?? `launch-${++launches}`
  writers.claim(key, cwd, surfaces.paths)

  let result
  try {
    result = await next(withControlledEngineering(e, 'odd-writer', controlled))
  } catch (error) {
    writers.release(key)
    throw error
  }
  if (result?.deny || !result?.agentId) {
    writers.release(key)
    return result
  }
  writers.rekey(key, result.agentId)
  admitted.set(result.agentId, surfaces.paths)
  return result
}

async function admitVerifier($, e, next) {
  const launch = () => next(withControlledEngineering(e, 'odd-verifier', controlled))
  noteVerifierAttempt()
  if (e.resume?.agentId) return launch()
  if (declaredHighRiskItem(e.prompt) !== undefined) return launch()
  const cwd = e.cwd ?? (await $.session.cwd())
  if (await namesExistingTask($, e.prompt, cwd)) return launch()
  if (await pastBackstop($, e)) return launch()
  return { deny: VERIFIER_REJECTION }
}

// A hook that throws before starting the agent refuses it.
function failClosed($, e, next) {
  return next.called ? next(e) : { deny: 'Vernier could not check this launch against its admission rules. Do the work inline.' }
}

export function installAdmission(on, options = {}) {
  controlled = options.controlled_engineering === true
  on('agent.spawn', { subagentType: 'vernier:odd-writer' }, admitWriter).catch(failClosed)
  on('agent.spawn', { subagentType: 'vernier:odd-verifier' }, admitVerifier).catch(failClosed)

  on('turn.step', trackStep)

  on('agent.report', async ($, e, next) => {
    writers.release(e.agentId)
    return next(e)
  })
}
