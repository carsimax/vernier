# Complete sample plugin

## What it is

A realistic plugin, `devkit`, that uses every component type a Claude Code plugin can hold: manifest with `userConfig`, skills, a legacy command, a subagent, settings hooks, a mod (hooks module), an MCP server, an LSP server, an output style, a theme, a monitor, a workflow, an executable, an eval suite, and a mod test. The repository is also its own single-plugin marketplace.

Every field and file shape below comes from the official docs (see [Sources](#sources)). The behaviour inside scripts (what `format.sh` formats, what the MCP server returns) is illustrative. Field names are not invented; where a value is a placeholder it says so.

## Tree

```text
devkit/                                   # repository root = marketplace root = plugin root
├── .claude-plugin/
│   ├── plugin.json                       # manifest
│   └── marketplace.json                  # single-entry marketplace, source "./"
├── README.md
├── package.json                          # MCP server dependencies
├── skills/
│   └── release-notes/
│       ├── SKILL.md
│       └── template.md                   # supporting file
├── commands/
│   └── about.md                          # legacy command -> /devkit:about
├── agents/
│   └── security-reviewer.md              # -> devkit:security-reviewer
├── hooks/
│   ├── hooks.json                        # settings hooks + mod module
│   └── register.js                       # hooks module (makes this a mod)
├── scripts/
│   ├── format.sh
│   ├── guard-bash.sh
│   └── install-deps.sh
├── servers/
│   └── notes-server.js                   # stdio MCP server
├── .mcp.json
├── .lsp.json
├── output-styles/
│   └── terse.md                          # -> devkit:terse
├── themes/
│   └── devkit-dark.json
├── monitors/
│   └── monitors.json
├── workflows/
│   └── audit-routes.js                   # -> /devkit:audit-routes
├── bin/
│   └── devkit-info                       # on the Bash tool's PATH
├── tests/
│   └── devkit.test.ts                    # `claude plugin test`
└── evals/
    └── release-notes-basic/
        ├── prompt.md
        └── graders/
            ├── mentions-version.md
            └── quality.md
```

## `.claude-plugin/plugin.json`

`commands`, `agents`, `outputStyles`, `workflows`, `themes`, and `monitors` are left unset so their default folders are scanned. Nothing here needs a custom path.

```json
{
  "name": "devkit",
  "displayName": "Dev Kit",
  "version": "1.0.0",
  "description": "Release notes, security review, formatting, a notes MCP server, Go code intelligence, and a status mod",
  "author": { "name": "Example Team", "email": "dev@example.com", "url": "https://example.com" },
  "homepage": "https://example.com/devkit",
  "repository": "https://github.com/example/devkit",
  "license": "MIT",
  "keywords": ["release", "review", "formatting", "mod"],
  "userConfig": {
    "notes_dir": {
      "type": "directory",
      "title": "Notes directory",
      "description": "Where the notes MCP server stores notes",
      "default": "~/devkit-notes"
    },
    "tickets_token": {
      "type": "string",
      "title": "Tickets API token",
      "description": "Token for the ticket lookup tool",
      "sensitive": true
    },
    "tone": {
      "type": "string",
      "title": "Release notes tone",
      "description": "Voice used by the release-notes skill",
      "options": ["neutral", "friendly", "formal"],
      "default": "neutral"
    }
  }
}
```

Notes:

- `options` requires Claude Code v2.1.271+; drop it to support older versions.
- `tickets_token` is sensitive: stored in the keychain, exported to hooks as `CLAUDE_PLUGIN_OPTION_TICKETS_TOKEN`, and passed to the mod via `register(on, options)`.

## `.claude-plugin/marketplace.json`

```json
{
  "name": "example-devkit",
  "description": "Marketplace for the devkit plugin",
  "owner": { "name": "Example Team", "email": "dev@example.com" },
  "plugins": [
    {
      "name": "devkit",
      "source": "./",
      "description": "Release notes, security review, formatting, and a status mod",
      "category": "development",
      "tags": ["release", "review"]
    }
  ]
}
```

Users install with `claude plugin marketplace add example/devkit` and `claude plugin install devkit@example-devkit`. The entry `name` matches `plugin.json`.

## `README.md`

```markdown
# Dev Kit

Install:

    claude plugin marketplace add example/devkit
    claude plugin install devkit@example-devkit

Then run `/plugin configure devkit@example-devkit` in a session to set the notes directory and token.
```

## `package.json`

```json
{
  "name": "devkit-mcp",
  "private": true,
  "type": "module",
  "dependencies": {
    "@modelcontextprotocol/sdk": "^1.0.0",
    "zod": "^3.23.0"
  }
}
```

The dependency versions are placeholders. For marketplace installs Claude Code can install Node.js dependencies automatically when it caches the plugin; the `SessionStart` hook below covers `--plugin-dir` development.

## Skills

### `skills/release-notes/SKILL.md`

```markdown
---
description: Drafts release notes from the git history since the last tag. Use when the user asks for release notes or a changelog entry.
---

Draft release notes for the changes since the most recent git tag.

1. Run `git describe --tags --abbrev=0` to find the last tag, then `git log <tag>..HEAD --oneline`.
2. Group commits into Features, Fixes, and Other.
3. Follow the layout in `${CLAUDE_PLUGIN_ROOT}/skills/release-notes/template.md`.
4. Write in a ${user_config.tone} tone.
5. Put the version from `package.json` or `plugin.json` in the heading.
```

Runs as `/devkit:release-notes`, or automatically when Claude matches the description. `${CLAUDE_PLUGIN_ROOT}` and the non-sensitive `${user_config.tone}` are substituted when the skill loads.

### `skills/release-notes/template.md`

```markdown
## <version> - <date>

### Features
- ...

### Fixes
- ...

### Other
- ...
```

## `commands/about.md`

```markdown
---
description: Describe what the devkit plugin provides
---

Explain in five bullet points what the devkit plugin adds: the release-notes skill, the security-reviewer agent, the format hook, the notes MCP server, and the status mod with its /devkit-status command.
```

Runs as `/devkit:about`. New work should prefer skills.

## `agents/security-reviewer.md`

```markdown
---
name: security-reviewer
description: Reviews code changes for security issues. Use after edits to authentication, input handling, or secrets.
model: sonnet
tools: Read, Grep, Glob
color: red
---

You are a security reviewer. Read the changed files (use `git diff --name-only` output provided by the caller) and report, by severity:

- Injection risks (SQL, shell, template)
- Authentication and authorization mistakes
- Secrets committed or logged
- Unsafe deserialization

For each finding give file:line, the risk, and a concrete fix. Report "No findings" when there are none.
```

Named `devkit:security-reviewer`; invoke explicitly with `@agent-devkit:security-reviewer`. `hooks`, `mcpServers`, and `permissionMode` would be ignored in a plugin agent, so they are not used.

## `hooks/hooks.json`

Holds settings hooks under `hooks` and the mod module under `modules` in the same file.

```json
{
  "description": "devkit settings hooks and hooks module",
  "hooks": {
    "SessionStart": [
      {
        "hooks": [
          { "type": "command", "command": "\"${CLAUDE_PLUGIN_ROOT}\"/scripts/install-deps.sh" }
        ]
      }
    ],
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [
          { "type": "command", "command": "\"${CLAUDE_PLUGIN_ROOT}\"/scripts/guard-bash.sh" }
        ]
      }
    ],
    "PostToolUse": [
      {
        "matcher": "Write|Edit",
        "hooks": [
          { "type": "command", "command": "\"${CLAUDE_PLUGIN_ROOT}\"/scripts/format.sh" }
        ]
      },
      {
        "matcher": "mcp__plugin_devkit_notes__add_note",
        "hooks": [
          { "type": "command", "command": "echo 'note saved' >&2" }
        ]
      }
    ]
  },
  "modules": ["./register.js"]
}
```

The last matcher uses the full MCP tool name `mcp__plugin_<plugin>_<server>__<tool>`; a matcher on `notes` alone would never fire.

## `hooks/register.js` (the mod)

Counts tool calls on the spinner, shows a status line, adds a `/devkit-status` command that opens a pane, registers a `ticket` tool for Claude, and refuses force pushes.

```javascript
// Shared state for every hook in this module
let calls = 0
let lastTool = ''
const PANE = 'devkit-status'

export function register(on, options) {
  // options holds userConfig values with defaults filled in
  const token = options.tickets_token

  on('session.start', async ($, e, next) => {
    $.ui.status('tool calls: 0')
    await $.tool.register({
      name: 'ticket',
      description: 'Look up a ticket by its id and return its title and status',
      inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
    })
    // Register commands last: a throw here skips the rest of the hook
    try {
      await $.command.register({ name: 'devkit-status', description: 'Open the devkit status pane', immediate: true })
    } catch (err) {
      $.ui.log('could not register /devkit-status: ' + err)
    }
    return next(e)
  })

  // Guard and count tool calls
  on('tool.call', { tool: 'Bash' }, async ($, e, next) => {
    if (/git push .*--force/.test(e.command)) {
      return { deny: 'Force pushes are not allowed. Push to a new branch instead.' }
    }
    return next(e)
  })

  on('tool.call', async ($, e, next) => {
    calls += 1
    lastTool = e.tool
    $.ui.status('tool calls: ' + calls)
    $.ui.invalidate('ui.render')
    return next(e)
  })

  // Claude sees this tool as mcp__devkit__ticket
  on('tool.call', { tool: 'mcp__devkit__ticket' }, async ($, e) => {
    if (!token) return { result: 'No tickets token configured. Run /plugin configure devkit@example-devkit.' }
    const response = await $.http.fetch('https://tickets.example.com/api/' + encodeURIComponent(e.id), {
      headers: { authorization: 'Bearer ' + token },
    })
    return { result: response.ok ? response.text : 'Lookup failed with status ' + response.status }
  })

  // Spinner suffix
  on('ui.render', { component: 'Spinner' }, async ($, e, next) => {
    return next({ ...e, props: { ...e.props, suffix: ' · tool calls: ' + calls + '…' } })
  })

  // /devkit-status opens a pane and prints nothing
  on('command.run', { command: 'devkit-status' }, async ($) => {
    await $.ui.open({ id: PANE, title: 'Dev Kit', closeOnEscape: true })
    return {}
  })

  // Draw the pane
  on('ui.render', { component: 'Pane' }, async ($, e, next) => {
    if (e.requestId !== PANE) return next(e)
    const { Box, Text } = $.ui.resolve(e)
    return Box({
      flexDirection: 'column',
      borderStyle: 'round',
      children: [
        Text({ bold: true, children: ['Dev Kit'] }),
        Text({ children: ['Tool calls this session: ' + calls] }),
        Text({ children: ['Last tool: ' + (lastTool || 'none')] }),
      ],
    })
  })

  // Tell the user when a turn ends
  on('turn.complete', ($, e, next) => {
    if (e.agentId === undefined && !e.isAborted) $.ui.toast('Turn finished after ' + calls + ' tool calls')
    return next(e)
  })
}
```

`flexDirection` and `bold` are assumed `Box`/`Text` props (Ink-style); confirm them against the type declarations Claude Code writes for your build (**unverified** prop names; the docs confirm `borderStyle`, `children`, `color`, `bold` on `Text`).

## Scripts

### `scripts/install-deps.sh`

```bash
#!/bin/bash
# Install node_modules into the persistent data dir when package.json changes.
set -euo pipefail
if ! diff -q "${CLAUDE_PLUGIN_ROOT}/package.json" "${CLAUDE_PLUGIN_DATA}/package.json" >/dev/null 2>&1; then
  cp "${CLAUDE_PLUGIN_ROOT}/package.json" "${CLAUDE_PLUGIN_DATA}/"
  (cd "${CLAUDE_PLUGIN_DATA}" && npm install --silent) || rm -f "${CLAUDE_PLUGIN_DATA}/package.json"
fi
```

### `scripts/guard-bash.sh`

```bash
#!/bin/bash
# PreToolUse hook: reads the hook JSON on stdin; exit 2 blocks the call and sends stderr to Claude.
input=$(cat)
cmd=$(printf '%s' "$input" | jq -r '.tool_input.command // ""')
if printf '%s' "$cmd" | grep -Eq 'rm -rf /($| )'; then
  echo "Blocked by devkit: refusing to remove the filesystem root." >&2
  exit 2
fi
exit 0
```

### `scripts/format.sh`

```bash
#!/bin/bash
# PostToolUse hook: format the file Claude just wrote or edited.
input=$(cat)
file=$(printf '%s' "$input" | jq -r '.tool_input.file_path // ""')
[ -z "$file" ] && exit 0
case "$file" in
  *.go) gofmt -w "$file" ;;
  *.ts|*.tsx|*.js|*.json|*.md) npx --no-install prettier --write "$file" >/dev/null 2>&1 || true ;;
esac
exit 0
```

`chmod +x scripts/*.sh bin/*`. The stdin fields (`tool_input.command`, `tool_input.file_path`) and the exit-2 convention are from the hooks reference; see [hooks.md](../claude-code/hooks.md).

## MCP server

### `.mcp.json`

```json
{
  "mcpServers": {
    "notes": {
      "command": "node",
      "args": ["${CLAUDE_PLUGIN_ROOT}/servers/notes-server.js"],
      "env": {
        "NOTES_DIR": "${user_config.notes_dir}",
        "NODE_PATH": "${CLAUDE_PLUGIN_DATA}/node_modules"
      }
    }
  }
}
```

Appears in `/mcp` as `plugin:devkit:notes`; its tools are `mcp__plugin_devkit_notes__<tool>`.

### `servers/notes-server.js`

Illustrative stdio server using the MCP TypeScript SDK; check the SDK's current API before shipping.

```javascript
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { z } from 'zod'
import { appendFile, mkdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { homedir } from 'node:os'

const dir = (process.env.NOTES_DIR || '~/devkit-notes').replace(/^~/, homedir())
const file = join(dir, 'notes.md')

const server = new McpServer({ name: 'notes', version: '1.0.0' })

server.tool('add_note', { text: z.string() }, async ({ text }) => {
  await mkdir(dir, { recursive: true })
  await appendFile(file, `- ${new Date().toISOString()} ${text}\n`)
  return { content: [{ type: 'text', text: 'Saved.' }] }
})

server.tool('list_notes', {}, async () => {
  const body = await readFile(file, 'utf8').catch(() => 'No notes yet.')
  return { content: [{ type: 'text', text: body }] }
})

await server.connect(new StdioServerTransport())
```

## `.lsp.json`

```json
{
  "gopls": {
    "command": "gopls",
    "args": ["serve"],
    "extensionToLanguage": { ".go": "go" },
    "requestTimeout": 120000,
    "diagnostics": true
  }
}
```

The plugin does not install `gopls`; it must be on the user's `PATH`.

## `output-styles/terse.md`

```markdown
---
name: terse
description: Answer in as few words as possible
keep-coding-instructions: true
---

Keep every reply short. Skip preambles and summaries. Use lists only when there are three or more items.
```

Appears in `/output-style` as `devkit:terse`.

## `themes/devkit-dark.json`

```json
{
  "name": "Dev Kit Dark",
  "base": "dark",
  "overrides": {
    "claude": "#7aa2f7",
    "error": "#f7768e"
  }
}
```

Appears in `/theme` as `Dev Kit Dark`. Only the `claude` and `error` override keys are confirmed by the docs example; see the custom theme format in the terminal-config docs for other keys.

## `monitors/monitors.json`

```json
[
  {
    "name": "app-errors",
    "command": "tail -F ./logs/error.log 2>/dev/null",
    "description": "Application error log"
  },
  {
    "name": "release-ci",
    "command": "\"${CLAUDE_PLUGIN_ROOT}\"/bin/devkit-info --watch-ci",
    "description": "CI status for the release branch",
    "when": "on-skill-invoke:release-notes"
  }
]
```

Monitors do not start under `claude -p` and cannot use `${user_config.*}`.

## `workflows/audit-routes.js`

```javascript
export const meta = {
  name: 'audit-routes',
  description: 'Audit every route handler for missing auth checks',
}

const found = await agent('List every .ts file under src/routes/.', {
  schema: { type: 'object', required: ['files'], properties: { files: { type: 'array', items: { type: 'string' } } } },
})

const audits = await pipeline(found.files, file =>
  agent(`Audit ${file} for missing authentication checks.`, { label: file }),
)

return audits.filter(Boolean)
```

Runs as `/devkit:audit-routes`.

## `bin/devkit-info`

```bash
#!/bin/bash
# Bare command available to Claude's Bash tool while the plugin is enabled.
case "${1:-}" in
  --watch-ci)
    while true; do
      gh run list --branch release --limit 1 --json status,conclusion 2>/dev/null
      sleep 60
    done
    ;;
  *)
    echo "devkit $(git describe --tags --always 2>/dev/null || echo unknown)"
    ;;
esac
```

## `tests/devkit.test.ts`

```typescript
import { expect, test } from 'claude-code/testing'

test('refuses force pushes', async ($, on) => {
  on('tool.call', () => ({ result: 'ok' }))
  const answer = await $.tool.call({ tool: 'Bash', command: 'git push origin main --force' })
  expect(answer.deny).toBe('Force pushes are not allowed. Push to a new branch instead.')
})
```

Run with `claude plugin test` from the plugin root. The shape of the value `$.tool.call` resolves to in the test kit is assumed from the events docs (`deny` field); confirm against the test kit stubs (**unverified**).

## Eval suite

### `evals/release-notes-basic/prompt.md`

```markdown
---
description: Release notes include the version and grouped sections
runs: 3
max_turns: 15
allowed_tools: [Read, Glob, Grep, Bash, Skill]
---

Write release notes for the changes since the last tag.
```

### `evals/release-notes-basic/graders/mentions-version.md`

```markdown
---
type: regex
pattern: "\\d+\\.\\d+\\.\\d+"
---
```

### `evals/release-notes-basic/graders/quality.md`

```markdown
---
type: llm
---

The reply groups changes under Features, Fixes, and Other headings and names the release version in the heading.
```

A real case usually also needs a git fixture (`case.yaml` `context.scaffold_script` with `--scaffold`); omitted here for brevity.

## Using it

```bash
# Develop
claude plugin validate . --strict
claude --plugin-dir .
#   in the session: /plugin configure devkit, /reload-plugins after edits,
#   /devkit:release-notes, /devkit:about, /devkit-status, /mcp
claude plugin test
claude plugin eval --runs 3

# Release
#   bump "version" in plugin.json, commit, then:
claude plugin tag --push

# Users
claude plugin marketplace add example/devkit
claude plugin install devkit@example-devkit
```

## Sources

- Add components to a plugin: https://code.claude.com/docs/en/plugins/components
- Plugin manifest reference: https://code.claude.com/docs/en/plugins/manifest-reference
- Marketplace reference: https://code.claude.com/docs/en/plugins/marketplace-reference
- Publish and distribute a plugin: https://code.claude.com/docs/en/plugins/publish
- Create a mod / Mods API / Draw in the interface / Test a mod: https://code.claude.com/docs/en/plugins/mods/create, https://code.claude.com/docs/en/plugins/mods/api, https://code.claude.com/docs/en/plugins/mods/interface, https://code.claude.com/docs/en/plugins/mods/test
- Test plugins with evals: https://code.claude.com/docs/en/plugin-evals
- Hooks reference: https://code.claude.com/docs/en/hooks
