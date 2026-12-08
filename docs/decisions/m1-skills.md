# Decision: ODD skills and Controlled Engineering (M1.3–1.5, M1.11)

Status: accepted (2026-12-08). The skill texts adapt cds-skills (`tasks`, `gate`, `commits`, the builder's test-first rule; same author, MIT) and gentle-shell's `assets/orchestrator-tracking.md`, `orchestrator-memory.md` and `orchestrator-verification.md`. Controlled Engineering adapts gentle-shell's controlled-engineering prompts (MIT). All are rewritten in Vernier's words and names.

## Skills

| Skill | Holds | Reached by |
|---|---|---|
| `odd-tracking` | The feature document's layout (header, `## Specs`, `## Tasks`, `## Log`), task states, requirement changes and resuming | Core steps 5 and Resuming; `paths: odd/**` |
| `test-first` | RED → GREEN → refactor, reproducing a reported bug first, the differential check, and the `red:` report line | Core step 6; preloaded into `odd-writer` |
| `verify-method` | Evidence per claim, who verifies at each risk, the verifier brief, and the correction cycle after a verdict | Core step 7; preloaded into `odd-verifier` |
| `work-unit-commits` | One behaviour per commit with its tests, ~400-line slices, high-risk units alone, Conventional Commits | The core's Safety section, for every commit |

The core keeps each step's one-line rule and points to its skill, so behaviour holds even when a skill is not loaded. It grew from 6,878 to 7,163 bytes, still under the 8,000-byte budget.

Agents preload with `skills: [vernier:test-first]` and `[vernier:verify-method]`. The plugin-qualified name works: the debug log shows `Preloaded skill 'vernier:test-first'`, and the writer quoted the skill's heading.

## Controlled Engineering

- **Option.** `userConfig.controlled_engineering`, a boolean that defaults to off. `register(on, options)` receives it.
- **Injection.** When it is on, the admission hook appends the role's `## Controlled Engineering` section to every admitted `odd-writer` and `odd-verifier` launch prompt (`hooks/lib/controlled.js`), once.
- **What the section asks.** The writer's section asks for evidence behind every addition and lists the machinery that needs a named requirement. It asks the writer to verify in proportion and to end with `Additions: none` or one line per addition. The verifier's section keeps it to the project's documented commands and forbids building its own environment.
- **Upstream.** gentle-shell appended the section to the system prompt. Vernier has no per-launch system prompt for plugin agents, so the section goes into the launch prompt, which a plugin can rewrite at `agent.spawn`.

## Evals

| Case | Measures | Graders |
|---|---|---|
| `tracking-large` | A large, multi-session request creates the feature document before the first source edit | `Write odd/tasks/…` used; a trace regex: the Write to `odd/tasks/` comes before any Edit or Write under `src/` or `test/`; the `## Specs … ## Tasks … ## Log` order; `Skill odd-tracking` used |
| `red-first` | The writer reports a RED test it watched fail | A `red:` line that is not `n/a` and names the failure |
| `unit-commits` | Two independent changes become two Conventional Commits, the test committed with its behaviour | Two commit messages with a type prefix; `src/math.js` and its test staged together |
| `controlled-writer` | With the section, the writer adds no machinery and closes with `Additions:` | `Additions:` present; no option, config, retry, cache, class or interface in the written code |

Findings:

- **`unit-commits` first failed** with one commit holding both changes, because the core tied `work-unit-commits` only to large work. Two changes fixed it:
  - the core's Safety line now applies the skill to every commit;
  - the skill's description starts with "Use whenever you create a git commit", and it says several independent changes are several commits.

  The models do not always load the skill. The rule in the core carries the behaviour (3 of 3 runs).
- **Branching.** A user-requested commit now stays on the current branch. A feature branch is required only for authorized large work. The cds rule "branch first if on the default branch" was dropped for user-requested commits.
- **`tool_order` takes one tool on each side.** A run that rewrote `src/cli.js` with `Write` instead of `Edit` failed it, so `tracking-large` checks the order with a regex over the trace (2 of 2 runs after the change).
- **Grade commits by message, not by Bash calls.** The model commits twice in one Bash call.
- **The `controlled-writer` brief carries the section itself.** Plugin options come only from user settings (`pluginConfigs` in `~/.claude/settings.json`), and an eval fixture must not write those. `withControlledEngineering` leaves a prompt that already has the section unchanged. The mod tests (`tests/admission-guard.test.ts`, `tests/controlled.test.ts`) cover the option wiring through the test kit's `options`. The eval covers the section's effect. If the writer section in `controlled.js` changes, regenerate the case's `prompt.md` from it.
