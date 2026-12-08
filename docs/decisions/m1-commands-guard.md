# Decision: status and resume commands, and the deny-only guard (M1.7, M1.12)

Status: accepted (2026-12-08). The guard adapts gentle-shell's `lib/destructive-command-guard.ts` and `lib/sensitive-paths.ts`, and cds-skills' `guard.sh` and `secret-guard.sh` (MIT), rewritten in Vernier's code.

## `/vernier:status` and `/vernier:resume`

- **Skills, not mod commands.** A mod's `$.command.register` name cannot contain `:`, and `/status` is a built-in. Plugin skills get the `vernier:` namespace on their own, so both commands are skills (`skills/status`, `skills/resume`) with `disable-model-invocation: true`. Only the user starts them.
- **A tool does the parsing.** `mcp__vernier__odd_status` (read-only) lists `odd/tasks/*.md` under the session's directory and parses each document deterministically in `hooks/lib/odd-status.js`. It reports the title, branch, objective, task counts per state, the open tasks and the next task, with open documents first. A missing directory reports that there are no documents. Only lines under `## Tasks` count as tasks. Unknown states are listed, not guessed.
  - A document is open while any task is pending, in progress or blocked, or while it has no tasks yet.
  - The next task is the one in progress, otherwise the first pending one.
- **Resume** calls the tool and picks a document: the one named in its argument, the only open one, or the user's choice when several are open. It then follows `vernier:odd-tracking`'s Resuming steps, which reconcile the document against `git status` and `git log`.
- **Checked live** on a sample repository. Status listed the open document and named its next task. Resume found that the document's branch and the commit cited for a `done` task did not exist, reported the mismatch, and asked before rewriting the document.

## Guard

- **Opt-in.** `userConfig.guard`, a boolean, off by default. When it is off, no hook is registered.
- **Deny-only.** One `tool.check` hook (`hooks/lib/guard-hook.js`) returns `deny` with a reason, or passes the call on with `next(e)`. It never returns `allow`, so it can only tighten the permission system. If the hook throws, it denies.
- **Destructive commands** (`hooks/lib/guard.js`, Bash and PowerShell):
  - `rm -r` on `/`, `.`, `..`, `~`, `$HOME` or `*`;
  - `find -delete` from the root or home directory;
  - `git reset --hard`, `git clean -f`, `git checkout -f` and `git checkout -- .`, `git restore .`, `git stash drop` and `git stash clear`, `git branch -D`;
  - force pushes (`--force`, `-f`, a `+refspec`, `--mirror`, `--delete`, and `--force-with-lease` onto main or master);
  - `DROP TABLE`, `DROP DATABASE`, `DROP SCHEMA` or `TRUNCATE` through psql, mysql, mariadb or sqlite3;
  - mkfs, fdisk, wipefs, diskutil erase, and `dd` onto a device.
- **How commands are read.** A tokenizer that respects quotes splits a command at `;`, `&&`, `||`, `|` and `&`. It blanks the body of a named heredoc. It skips assignments and the wrappers `sudo`, `env`, `command`, `exec`, `nohup`, `nice`, `time`, `timeout` and `xargs`. It reads inside `sh`/`bash`/`zsh`/`dash -c`, `eval`, `find -exec`, `$(…)` and backticks, to a depth of 4. Quoted text in an argument (`git commit -m "rm -rf /"`, `echo "git reset --hard"`) is not a command.
- **Sensitive paths:**
  - SSH directories and keys, `.credentials` directories, keychains, AWS credentials and GitHub CLI tokens;
  - `.envrc`, `.netrc`, `.npmrc` and `.pypirc`;
  - `auth.json` and `credentials.json`;
  - `.pem`, `.key`, `.p12` and `.pfx` files;
  - `.env` and its variants.

  Env templates (`.env.example`, `.env.sample`, `.env.template`, `.env.dist`, `.env.defaults`) are exempt. The paths apply to the path keys of file tools (`file_path`, `path`, `notebook_path`) and to every word of a shell command, including the value after `=`.
- **Not a shell interpreter.** It reads literal forms. Variables, aliases, functions and generated commands pass through to the normal permission check. The guard is a backstop against an obvious mistake, not a sandbox.
- **Upstream differences.** gentle-shell's guard also asks before softer destructive git actions; here they are either denied (stash drop, branch -D) or left to permissions (rebase). cds-skills' refusal of every direct push to main is left out: Vernier's delivery flow sometimes pushes main by design.

### Runtime finding

`tool.check` runs for user-tier mods, and their `deny` is enforced: the debug log shows `allow -> deny by plugins cc-plugin-sec-default, vernier: Vernier guard: …`. On the same call, Claude Code also logs "its tool.check hook was skipped. cc-plugin-sec-default runs first and sent the event on past it". That message is misleading: the built-in passes the hook's tightening on and ignores an `allow`.

## Tests

- `tests/guard.test.ts` covers the deny list: 42 commands that must be denied and 27 that must pass, including quoted and heredoc lookalikes. It also covers sensitive and ordinary paths, the tokenizer, and the verdict for each tool.
- `tests/guard-hook.test.ts`:
  - with the option off, nothing is refused;
  - with it on, denials stop before the check beneath;
  - a call the guard does not deny gets the verdict beneath unchanged (`ask`, `deny` or `allow`), so the guard never approves.
- `tests/odd-status.test.ts` covers the parser, the report and the tool reading `odd/tasks/` through `$.fs`.
- **Checked live** with `--settings` setting `pluginConfigs["vernier@inline"].options.guard` to true:
  - `git reset --hard` and `cat .env` were denied with the guard's reason;
  - `git status` ran;
  - `Read .env` was denied.
