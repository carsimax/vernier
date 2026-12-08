// Wires the deny-only guard (./guard.js) into `tool.check` when the user turns
// on the `guard` option. It returns `deny` or passes the call on: it never
// returns `allow`, so it can only tighten the permission system.
import { guardVerdict } from './guard.js'

export async function checkCall($, e, next) {
  const input = e.input ?? {}
  const reason = guardVerdict(e.tool, input)
  if (reason) return { decision: 'deny', reason }
  return next(e)
}

// A guard that fails cannot tell what it would have refused.
function guardFailed() {
  return { decision: 'deny', reason: 'Vernier guard failed while checking this call; it was not run.' }
}

export function installGuard(on, options = {}) {
  if (options.guard !== true) return
  on('tool.check', checkCall).catch(guardFailed)
}
