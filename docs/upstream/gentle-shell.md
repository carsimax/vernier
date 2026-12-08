# Upstream analysis: gentle-shell

gentle-shell (`reference/gentle-shell/`, gitignored clone of https://github.com/Gentleman-Programming/gentle-shell) is the second upstream. It complements [Gentle-AI](./gentle-ai.md): gentle-ai *configures* existing agents, while gentle-shell *is* an agent workspace built on Pi. This page records only what is new or different from gentle-ai. Paths are relative to `reference/gentle-shell/`. Snapshot: upstream `cd91ec471` (gentle-pi 5.2.1), analysed 2026-12-07.

## What it is

- **A Pi package.** The npm name is still `gentle-pi` (v5.2.1) and it installs the CLI `gentle-shell` (`package.json:2-9`). It is TypeScript on Node `^22.19 || >=23.6`, packaged as Pi extensions, themes, prompts and skills, and needs Pi ≥ 1.2.0.
- **Size.** 34 extensions (about 30.8k lines, largest `extensions/gentle-ai.ts` at 14.3k) and 321 helper modules in `lib/`.
- **Fills Pi's gaps:**
  - subagents: `subagent_run`, `subagent_continue`, `subagent_status`, `subagent_result` and related tools (`extensions/gentle-agents.ts`);
  - a `todo` tool;
  - `ask_user_question` and `ask_user_choice`;
  - background `bash`, `Monitor`, `job_list` and `job_stop`;
  - a full TUI workspace.

  Claude Code already has all of these natively.
- **Two-way link with gentle-ai.** gentle-ai installs `npm:gentle-pi`. In return, gentle-shell's postinstall downloads a SHA-pinned gentle-ai v5.2.0 Go binary (`scripts/gentle-ai-installer.mjs:41`), which owns RDD authority, risk assessment and telemetry.
- **Prompts shared by contract mirroring, not by shared code.**
  - `contracts/review-provider-contract-mirror/v1.7.0/bundle/{routing,orchestration}/pi.md` is checked against a SHA lock and fails closed on drift (`extensions/gentle-ai.ts:1682-1724`).
  - `routing/pi.md` is byte-identical to gentle-ai's `routing-pi.md`.
- **Forked assets.** Skills and agents were copied from gentle-ai and then diverged. The largest drift is in `branch-pr`, `issue-creation`, `judgment-day`, `skill-creator`, `chained-pr` and `work-unit-commits`.
  - The workers are named `gentle-ai-explore`, `gentle-ai-worker` and `gentle-ai-verify`.
  - There is no `review-refuter` agent; the refuter runs inside the Go binary.
- **Prompt architecture: always-on core plus lazy cards.** `assets/orchestrator.md` (about 9 KB) is always loaded. It points to cards that load on demand, about 87 KB in total: `orchestrator-{delegation,writer,verification,tracking,memory,skills,maintenance,quota-recovery,full-delegation}.md`.

## Runtime enforcement of ODD (new)

gentle-ai only states the ODD rules in prompts. gentle-shell enforces them in code:

| Mechanism | Rule | Source |
|---|---|---|
| Writer admission | A writer launch is rejected unless it carries `Spec: odd/tasks/<f>.md … T<n>`, the context backstop is reached, or two or more writers launch together with pairwise-disjoint `## Allowed edit surfaces` | `lib/writer-surfaces.ts:87-154`; `docs/readme-reference.md:808-812` |
| Verifier admission | A launch needs `Risk: item N`; a settle-time reminder fires when a risk is declared but no verifier ran; each verifier has a time budget | `lib/verifier-admission.ts:13-28`; `docs/readme-reference.md:814-818` |
| Exploration budget | One notice once discovery passes 3 lookups or 40 KB of output | `lib/exploration-budget.ts:6-60` |
| Context backstop | A notice to delegate at `min(150k tokens, 0.15 × window)` | `lib/context-backstop.ts:10-13` |
| Commit slice signal | After each `git commit`, the authored lines compared with 400 | `lib/commit-slice-signal.ts:9` |
| Conflict-marker guard | Blocks a commit that would add conflict markers | `docs/gentle-shell.md:425-435` |
| ODD phase | Tool `gentle_odd_phase` with phases authorizing, exploring, researching, deciding, planning, implementing, checking, closing; shown in the UI | `lib/odd-phase.ts:16-25` |

Prompt additions over gentle-ai:

- **Phase reporting.**
- **Authorized work continuity:** when a turn may end.
- **The todo list as a projection.** Required for large work, never a third authority beside the feature document and memory. It adds `blocked` and `dropped` states.
- **Review cadence per commit:**
  - passive and low risk: silent;
  - medium: waits for the 400-line PR slice;
  - high: reviewed at once.
- **Controlled Engineering:** an opt-in section against unrequested machinery; writers close with an `Additions:` line (`extensions/gentle-ai.ts:1802-1883`).

## RDD differences

The engine is the same Go binary; gentle-shell adds a host adapter (about 45 `lib/review-*.ts` files) on contract `gentle-ai.review-integration/v2`. Its semantics are newer than the ones in [gentle-ai.md](./gentle-ai.md#rdd-receipt-driven-development):

- **When a review is due.** Only for high risk. Medium risk waits for the 400-line slice.
- **Lenses.** The agent picks the relevant ones and gives a `lensesReason`, instead of a fixed mapping (medium = 1 lens, high = 4R) (`contracts/.../orchestration/pi.md:7-18`).
- **No hard Stop block.**
  - One reminder per target per session when the agent ends.
  - A non-blocking notice on `git push` and `gh pr`.
- **One call for the lifecycle.** `gentle_review_run` drives the whole lifecycle.
- **Consent.** One grant per session and clone, held only in memory.
- **Reviewers** run in-process, without tools and under a timeout.
- **Correction budget:** `min(200, ceil(lines / 2))`.

## Memory and code index

- **Memory** is not bundled. The companion package `gentle-engram` talks to the global Engram server at `127.0.0.1:7437`. The protocol matches gentle-ai's, plus a lifecycle `list` review when a session starts.
- **Code index:** CodeGraph stays optional, as in gentle-ai. gentle-shell only counts `mcp__codegraph__*` calls toward the exploration budget.

## Other features

### Workspace UI

- A right rail with Status, Changes, TODO, Agents, Jobs, Stats and Usage cards.
- **Gentle Changes:** git state for the repo and for every worktree its subagents used, plus a two-pane diff viewer.
- **Gentle Agents:** a live card per subagent (model, tokens, cost, elapsed time) and an overlay with thread history.
- **Gentle Todo:** the card turns amber when the plan goes stale.
- A command palette, the Stats and Usage views, a guided tour, Vim editing and prompt history.

### Other surfaces

- **Gentle Tower:** a local web view.
- **Desktop front ends:** Herdr and GPUI, driven over RPC.
- **Gentle Design:** HTML design directions with comments.
- Music, voice and audio notifications.

### Profiles and modes

- Profiles set a model and effort per role, with fallback chains.
- Orchestrator mode is `organic` or `full-delegation`.
- Personas: `gentleman` or `neutral`.

### Trust boundary

- Permission modes Normal, Auto (an LLM classifier), YOLO and Super Yolo.
- A deny list for destructive bash commands (`lib/destructive-command-guard.ts`).
- A shared list of sensitive paths (`lib/sensitive-paths.ts`).
- A path-consent fence: a write outside the session worktree asks once per exact target.

### Sessions

- A private scratch `TMPDIR` per session, with a ledger of created clones and worktrees.
- A resume hint and a per-session status JSON file.
- Messaging between orchestrators of different sessions.

## Third-party dependencies

| Dependency | Purpose |
|---|---|
| `@earendil-works/pi-coding-agent`, `pi-ai`, `pi-tui`, `typebox` | Host runtime, model API, TUI, schemas |
| `@heyhuynhgiabuu/pi-pretty` | Tool rendering |
| gentle-ai Go binary v5.2.0 | RDD authority, risk assessment, telemetry |
| `gentle-engram` + Engram core | Memory |
| `rpiv-ask-user-question`, `pi-web-access`, `pi-btw` | Companion packages |
| CodeGraph (optional) | Code index |
| `mermaid`, `pixi.js`, `vite` | Tower web view |
| Herdr, GPUI, Parakeet, gentle-stream, system audio players | Desktop, voice, music, sound |
| Telemetry, `git`, `gh` | Usage events, Changes view, review and PRs |

## What Vernier takes and what it leaves

**Takes** (mapped in the [roadmap](../roadmap.md)):

- always-on core plus lazy cards, with a digest lock on the ODD text;
- writer and verifier admission;
- exploration-budget, context-backstop, commit-slice and conflict-marker notices;
- the ODD phase, shown in the UI;
- Controlled Engineering;
- a destructive-command and sensitive-path guard (deny only);
- Changes and Tasks panes, plus a status band;
- the newer `judgment-day` text;
- the newer RDD semantics;
- profiles through `userConfig`.

**Leaves:**

- **Claude Code already has these:** subagent, todo, question and background-job tools; permission modes; model routing; skill discovery.
- **Need third-party or network components:** Tower, the desktop front ends, music, voice, audio, the NaN provider, usage meters, telemetry.
- **Need process-environment control:** the scratch `TMPDIR` and messaging between sessions.
- **Ruled out by Vernier's no-bypass principle:** Auto, YOLO and Super Yolo permission modes.
