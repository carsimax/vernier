# Decision: how instructions reach the model (M0.4, M0.4b)

Status: accepted (2026-12-07). Measured on Claude Code 2.1.339, `claude -p --plugin-dir`, Haiku 5.5, on an account whose organization has a managed policy.

## Question

The roadmap planned to deliver the always-on ODD core through the mod `prompt.section` event, falling back to `SessionStart` context. Compare the channels on three points: does the text survive `/compact`, does it reach subagents, and what does it cost in tokens?

## Method

One spike plugin injected a different marker word through each channel. Claude was then asked which markers it could see, in the main thread and in a `general-purpose` subagent. The session was compacted with `/compact`, resumed and asked again. Debug logs and the transcript confirmed each result.

| Channel | Marker |
|---|---|
| Mod `prompt.compose`: add a section `vernier:core` | KIWI |
| Mod `prompt.section`: append to an existing section | KIWI |
| Mod `prompt.context`: add a context block | MANGO |
| Plugin `SessionStart` command hook (stdout) | PAPAYA |
| Mod `prompt.submit`: add `context` | LIME |
| Plugin `SubagentStart` command hook (`additionalContext`) | GUAVA |

## Results

| Channel | Main thread | Subagent | After `/compact` | Token cost |
|---|---|---|---|---|
| `prompt.compose`, `prompt.section`, `prompt.context` | **Never delivered** | No | n/a | n/a |
| `SessionStart` hook | Yes | **No** | **Yes**: `SessionStart:compact` fires and re-injects it | Once per session start and once per compaction, then cached with the transcript |
| `prompt.submit` context | Yes | No | Yes (new prompts) | **On every user prompt**: grows the transcript by its size each turn |
| `SubagentStart` hook | No | Yes | n/a | Once per subagent launch |

**The system-prompt events are closed to Vernier.** The built-in guard mod `cc-plugin-sec-default` runs first and passes `prompt.compose`, `prompt.section` and `prompt.context` on past every user-tier mod. The debug log reads `vernier: prompt.compose bypassed by cc-plugin-sec-default (tier user)`. Vernier installs as a user-tier plugin, so it cannot add or change system-prompt sections. Whether an account without a managed policy behaves differently is **unverified**: this was the only account tested. Vernier must work on managed accounts either way.

`--safe-mode` turns the whole plugin off, the `SessionStart` hook included.

## Decision

1. **The always-on core goes through the plugin's `SessionStart` command hook.** It runs in exec form, `cat ${CLAUDE_PLUGIN_ROOT}/instructions/core.md`. For `SessionStart`, plain stdout becomes context, so this needs no JSON, script or runtime. It also runs where mods do not (see [degraded mode](./m0-degraded-mode.md)).
2. **The core stays small, and the detail lives in lazy cards (skills)**, as in gentle-shell. Hook stdout is capped at **10,000 characters**; anything longer is saved to a file and replaced by a 2,000-character preview. `scripts/check.sh` fails the build when `core.md` reaches 8,000 bytes.
3. **Subagents get their instructions from their own definitions.** Each Vernier agent (`odd-explorer`, `odd-writer`, `odd-verifier`, …) carries its rules in its agent file. `SubagentStart` stays available if built-in subagents (`general-purpose`, `Explore`) ever need a Vernier note. It needs a one-line JSON object, so M1 decides that case.
4. **`prompt.submit` context is not used for the core.** It costs the full text on every prompt. It suits short notices that change from turn to turn (M1.9 budget notices), if those need a channel.
5. **Revisit** if a Claude Code release lets user-tier mods into `prompt.compose`. A `session`-scope section would then be the cheaper channel: cached with the system prompt and rebuilt after compaction.

## Digest lock (M0.4b)

`instructions/core.md` is the single source: the hook injects it byte for byte. `plugins/vernier/tests/core.lock` holds its git blob digest (`git hash-object`). `scripts/check.sh` fails when the two differ, and when `hooks/hooks.json` stops pointing at the file. A one-byte change was tested and fails the check. An intended edit updates the lock in the same commit.

This uses `git` rather than a mod test because the test kit cannot read non-code files (see [layout](./m0-plugin-layout.md#checks-m06)).
