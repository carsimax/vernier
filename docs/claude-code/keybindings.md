# Keyboard shortcuts, vim mode and terminal setup

Claude Code's terminal UI has a fixed set of default shortcuts, a remappable action layer configured in `~/.claude/keybindings.json`, an optional vim editor mode, and a few terminal-side settings that must be correct for some keys (Shift+Enter, Option/Alt) to reach Claude Code at all.

Related: [settings.md](./settings.md) (`editorMode`, `vimInsertModeRemaps`, `theme`, `tui`, `preferredNotifChannel`), [permissions.md](./permissions.md#permission-modes) (Shift+Tab mode cycle), [statusline.md](./statusline.md), [hooks.md](./hooks.md) (Notification hook).

> Source snapshot: official docs at `code.claude.com/docs/en/interactive-mode`, `/keybindings` and `/terminal-config` fetched 2026-12-07. Shortcuts vary by platform and terminal; press `?` on an empty prompt for the in-app list.

## Default shortcuts

### General controls

| Shortcut | Action |
| :- | :- |
| `Ctrl+C` | Interrupt; with nothing running, first press clears input, second exits |
| `Ctrl+D` | Exit (press twice within 800 ms); deletes forward when the prompt has text |
| `Esc` | Interrupt Claude mid-turn (keeps work so far) or close a dialog |
| `Esc` `Esc` | Clear the draft (recallable with Up); on empty input, open the rewind menu |
| `Shift+Tab` (`Alt+M` on some Windows setups) | Cycle permission modes |
| `Ctrl+G` or `Ctrl+X Ctrl+E` | Edit prompt in `$EDITOR` |
| `Ctrl+L` | Redraw the screen (keeps input and history) |
| `Ctrl+O` | Toggle transcript viewer (verbose tool output) |
| `Ctrl+R` | Reverse history search (`Ctrl+S` inside cycles scope: session, project, everywhere) |
| `Ctrl+V` / `Cmd+V` (iTerm2) / `Alt+V` (Windows, WSL) | Paste image as `[Image #N]` |
| `Ctrl+B` | Background running Bash commands and agents (press twice in tmux) |
| `Ctrl+T` | Toggle Claude's to-do checklist (not `/tasks`) |
| `Ctrl+S` | Stash / restore the prompt |
| `Ctrl+Z` | Suspend (Unix); `fg` to resume |
| `Ctrl+X Ctrl+K` | Stop all background subagents (press twice within 3 s) |
| `Ctrl+Enter` or `Ctrl+X Ctrl+S` | Send queued messages now |
| `Ctrl+X Enter` | Queue the message without interrupting the turn |
| `Option+P` / `Alt+P` | Model picker |
| `Option+T` / `Alt+T` | Toggle extended thinking (no effect on always-thinking models) |
| `Option+O` / `Alt+O` | Toggle fast mode |
| `Up`/`Down`, `Ctrl+P`/`Ctrl+N` | Move within multi-row input, then navigate history |
| `Tab` | Accept autocomplete; on permission prompts, open a comment field |
| Hold or tap `Space` | Voice dictation (when enabled) |

### Text editing (readline style)

| Shortcut | Action |
| :- | :- |
| `Ctrl+A` / `Ctrl+E` | Start / end of the current logical line |
| `Ctrl+K` / `Ctrl+U` | Delete to end / start of line (kept for paste) |
| `Ctrl+W` | Delete back to previous whitespace (whole path or `--flag=value`) |
| `Ctrl+Y`, then `Alt+Y` | Paste deleted text, cycle paste history |
| `Alt+B` / `Alt+F` / `Alt+D` | Word back / forward / delete (letters and digits only; punctuation separates words) |
| `Option+Delete` (macOS) / `Ctrl+Backspace` (Windows) | Delete previous word |
| `Ctrl+_` or `Ctrl+Shift+-` | Undo |

These word-editing keys are not remappable. The `keybindingFlavor` setting is deprecated (v2.1.261+) and has no effect.

### Multiline input

| Method | Works where |
| :- | :- |
| `\` then `Enter` | All terminals |
| `Ctrl+J` | All terminals |
| `Shift+Enter` | Native in iTerm2, WezTerm, Ghostty, Kitty, Warp, Windows Terminal 1.25+, other Kitty-protocol terminals (v2.1.269+); run `/terminal-setup` for VS Code, Cursor, Devin Desktop, Alacritty < 0.16, Zed; unavailable in gnome-terminal, older Windows Terminal, JetBrains |
| `Option+Enter` | macOS with Option as Meta |
| Paste | Large pastes collapse to `[Pasted text #N +X lines]` (over 800 chars or 3 lines) |

### Prompt prefixes

| Prefix | Meaning |
| :- | :- |
| `/` | Command or skill (MCP prompts appear as `/server:prompt (MCP)`) |
| `!` | Shell mode: run a command directly and add its output to the session |
| `@` | File path mention (also MCP resources, and other live sessions) |
| `:` | Emoji shortcode |
| `?` (empty input) | Toggle shortcut help |

### Transcript viewer (`Ctrl+O`)

`q` / `Ctrl+C` / `Esc` exit; `Ctrl+E` toggles show-all (classic renderer); in fullscreen rendering `?` shows help, `{` / `}` jump between prompts, `v` opens the conversation in `$VISUAL`/`$EDITOR`.

## `~/.claude/keybindings.json`

Run `/keybindings` to create or open the file. Changes apply live without restart.

```json
{
  "$schema": "https://www.schemastore.org/claude-code-keybindings.json",
  "$docs": "https://code.claude.com/docs/en/keybindings",
  "bindings": [
    {
      "context": "Chat",
      "bindings": {
        "ctrl+e": "chat:externalEditor",
        "ctrl+s": null,
        "meta+g": "command:compact"
      }
    }
  ]
}
```

| Field | Description |
| :- | :- |
| `$schema` | Optional JSON Schema URL for editor completion |
| `$docs` | Optional documentation URL |
| `bindings` | Array of `{ "context": <Context>, "bindings": { "<keystroke>": "<action>" or null } }` |

`null` unbinds a default. `command:<name>` runs `/<name>`.

### Contexts

`Global`, `Chat`, `Autocomplete`, `Settings`, `Confirmation`, `Tabs`, `Help`, `Transcript`, `HistorySearch`, `Task`, `ThemePicker`, `Attachments`, `Footer`, `MessageSelector`, `DiffDialog`, `DiffPanel`, `ModelPicker`, `EffortSlider`, `Select`, `Plugin`, `AbovePrompt`, `AbovePromptInput`, `AbovePromptSelect`, `Pane`, `PaneField`, `Agents`, `Scroll`.

### Actions (selection; full list in the official page)

| Action | Default | Description |
| :- | :- | :- |
| `app:interrupt` | Ctrl+C | Cancel current operation |
| `app:exit` | Ctrl+D | Exit |
| `app:redraw` | unbound | Force redraw |
| `app:toggleTodos` | Ctrl+T | Toggle to-do checklist |
| `app:toggleTranscript` | Ctrl+O | Toggle transcript |
| `history:search` / `previous` / `next` | Ctrl+R / Up / Down | History |
| `chat:cancel` | Escape | Cancel current input |
| `chat:clearInput` | Ctrl+L | Redraw, preserving input |
| `chat:clearScreen` | Cmd+K | Same as `chat:clearInput` |
| `chat:killAgents` | Ctrl+X Ctrl+K | Stop background subagents |
| `chat:cycleMode` | Shift+Tab | Cycle permission modes |
| `chat:modelPicker` | Meta+P | Model picker |
| `chat:fastMode` | Meta+O | Toggle fast mode |
| `chat:thinkingToggle` | Meta+T | Toggle extended thinking |
| `chat:submit` | Enter | Submit |
| `chat:queueSubmit` | Ctrl+X Enter | Queue without interrupting |
| `chat:sendNow` | Ctrl+Enter, Ctrl+X Ctrl+S | Send queued messages now |
| `chat:newline` | Ctrl+J | Newline without submitting |
| `chat:undo` | Ctrl+_, Ctrl+Shift+- | Undo |
| `chat:externalEditor` | Ctrl+G, Ctrl+X Ctrl+E | External editor |
| `chat:stash` | Ctrl+S | Stash prompt |
| `chat:imagePaste` | Ctrl+V (Alt+V on Windows/WSL) | Paste image |
| `command:<name>` | unbound | Run `/<name>` |
| `autocomplete:accept` / `dismiss` / `previous` / `next` | Tab / Escape / Up / Down | Autocomplete |
| `confirm:yes` / `no` / `previous` / `next` / `toggle` | Enter / Escape / Up / Down / Space | Dialogs |
| `transcript:toggleShowAll` / `exit` | Ctrl+E / q, Ctrl+C, Escape | Transcript |
| `historySearch:next` / `accept` / `cancel` / `execute` / `cycleScope` | Ctrl+R / Escape, Tab / Ctrl+C / Enter / Ctrl+S | History search |
| `task:background` | Ctrl+B, Ctrl+X Ctrl+B | Background current task |
| `theme:toggleSyntaxHighlighting` | Ctrl+T | In `/theme` |
| `select:next` / `previous` / `accept` / `cancel` | Down, J, Ctrl+N / Up, K, Ctrl+P / Enter / Escape | Lists |
| `modelPicker:decreaseEffort` / `increaseEffort` / `thisSessionOnly` | Left / Right / s | Model picker |
| `effortSlider:*` | Left / Right / Tab / s | `/effort` slider |
| `plugin:toggle` / `install` / `favorite` | Space / I / F | `/plugin` dialog |
| `abovePrompt:toggle` / `focus` | Ctrl+X Ctrl+A / Ctrl+X Tab | Band above the prompt (mods) |
| `pane:grow` / `shrink` / `close` | Ctrl+X Left/Up / Ctrl+X Right/Down / Ctrl+X X | Mod panes |
| `app:cycleDiffBase` | Ctrl+X B | Diff panel base |
| `agents:switchView` / `togglePin` / `find` / `rename` | Ctrl+S / Ctrl+T / Ctrl+F / Ctrl+R | Agent view |
| `voice:pushToTalk` | Space | Dictation |
| `scroll:*`, `selection:*` | wheel, PageUp/Down, Ctrl+Home/End, Shift+arrows, Ctrl+Shift+C / Cmd+C | Fullscreen scrolling and selection |

### Keystroke syntax

- Modifiers joined with `+`: `ctrl`/`control`, `shift`, `alt`/`opt`/`option`/`meta`, `cmd`/`command`/`super`/`win` (the last group only in terminals that report Super, such as Kitty-protocol terminals).
- Case-insensitive: `K` == `k`; write `shift+k` for Shift+K.
- Special keys: `escape`/`esc`, `enter`/`return`, `tab`, `space`, `up`/`down`/`left`/`right`, `pageup`/`pagedown`, `home`/`end`, `backspace`/`delete`, `wheelup`/`wheeldown`.
- **Chords**: space-separated (`ctrl+k ctrl+s`), each keystroke within 3 seconds. Default chords use the `ctrl+x` prefix; to reclaim `ctrl+x` as a single key, unbind every chord on it in each context that defines one (`Chat`, `Task`, `DiffPanel`, `Pane`, `PaneField`).
- Non-US layouts: write Ctrl shortcuts with Latin letters; Kitty-protocol terminals match by physical US position under non-Latin layouts.

### Reserved and conflicting keys

| Cannot rebind | Reason |
| :- | :- |
| Ctrl+C | Interrupt/cancel |
| Ctrl+D | Exit |
| Ctrl+M | Always Enter |
| Ctrl+[ | Always Escape |
| Ctrl+I | Always Tab |
| Ctrl+H | ASCII backspace (see `CLAUDE_CODE_BS_AS_CTRL_BACKSPACE`) |
| Caps Lock | Not delivered to terminal apps |

Multiplexer conflicts: Ctrl+B (tmux prefix; press twice), Ctrl+A (GNU screen), Ctrl+Z (SIGTSTP).

Bare letters/digits/Space bound to actions still type into focused text fields (for example the `Other` answer row); non-printing keys, modified keys and chord continuations still trigger bindings.

### Validation

Invalid JSON, misspelled modifiers (`ctl+k`, whole binding ignored), a space next to `+` (`ctrl+ k` becomes a chord that never fires), invalid contexts, unknown actions (skipped; default stays), reserved-key conflicts, and duplicates are logged as warnings. Run `claude --debug` to see them.

## Vim editor mode

Enable via `/config` > **Editor mode**, or `"editorMode": "vim"` in settings (`"normal"` to disable). Enter still submits in INSERT mode; use `o`/`O` or `Ctrl+J` for newlines.

| Area | Supported keys |
| :- | :- |
| Mode switching | `Esc`/`Ctrl+[` to NORMAL; `i`, `I`, `a`, `A`, `o`, `O`; `v`, `V` visual |
| Navigation | `h j k l`, `Space`, `w e b`, `0 $ ^`, `gg`, `G`, `f F t T {char}`, `;`, `,`, `%` (v2.1.301+), `/` (history search) |
| Editing | `x`, `r{char}`, `dd`, `D`, `dw de db`, `df dt`, `dj dk`, `dgg dG`, `d0 c0 y0`, `d% c% y%`, `cc`, `C`, `cw ce cb`, `s`, `S`, `yy`/`Y`, `yw ye yb`, `p P`, `>> <<`, `J`, `u`, `.` |
| Text objects | `iw aw`, `iW aW`, `i" a"`, `i' a'`, `i( a(`, `i[ a[`, `i{ a{` |
| Visual mode | `d x y c s p P r{char} ~ u U > < J o`, text objects, `v`/`V` toggle; no block-wise `Ctrl+V` |

At the start or end of input, `j`/`k` navigate history. In NORMAL mode `?` shows help.

Vim keys are not remappable in `keybindings.json`. To map a two-key INSERT sequence to Escape use `vimInsertModeRemaps` (user, `--settings` or managed settings only; project files are ignored):

```json
{
  "editorMode": "vim",
  "vimInsertModeRemaps": { "jj": "<Esc>" }
}
```

Keybindings and vim mode coexist: Escape in vim switches to NORMAL rather than triggering `chat:cancel`; most Ctrl shortcuts pass through. In a question's `Other` row, press Esc twice to cancel, or bind e.g. `"ctrl+q": "select:cancel"` in the `Select` context.

## Terminal setup

| Problem | Fix |
| :- | :- |
| Shift+Enter submits | Use `Ctrl+J` or `\` Enter; run `/terminal-setup` (VS Code, Cursor, Devin Desktop, Alacritty < 0.16, Zed); in tmux add the config below |
| Option shortcuts do nothing (macOS) | Apple Terminal: Settings > Profiles > Keyboard > "Use Option as Meta Key". iTerm2: Profiles > Keys > Left/Right Option = "Esc+". VS Code: `"terminal.integrated.macOptionIsMeta": true` |
| No alert when Claude finishes | `"preferredNotifChannel": "terminal_bell"` (values: `auto`, `terminal_bell`, `iterm2`, `iterm2_with_bell`, `kitty`, `ghostty`, `notifications_disabled`), or a `Notification` hook (for example `afplay /System/Library/Sounds/Glass.aiff`). iTerm2 needs "Send escape sequence-generated alerts" |
| tmux | See config below |
| Backspace deletes a word on Windows | `CLAUDE_CODE_BS_AS_CTRL_BACKSPACE=0` |
| Flicker / scroll jumps | `/tui fullscreen` or `CLAUDE_CODE_NO_FLICKER=1`; `CLAUDE_CODE_FORCE_SYNC_OUTPUT=1` for undetected synchronized-output terminals |
| Wide-terminal prose | `maxProseWidth` (min 40 columns) |
| Session status in terminal tab | OSC 7501 Program Status Protocol, automatic (v2.1.295+); disabled by `CLAUDE_CODE_DISABLE_TERMINAL_TITLE=1` |

`~/.tmux.conf` (then `tmux source-file ~/.tmux.conf`, re-attach and restart Claude Code):

```bash
set -g allow-passthrough on
set -g focus-events on
set -s extended-keys on
set -as terminal-features 'xterm*:extkeys'
```

`/terminal-setup` in VS Code/Cursor also sets `terminal.integrated.gpuAcceleration` to `"off"` and adjusts scroll sensitivity; in iTerm2 it enables clipboard access for `/copy`; in Apple Terminal (macOS 26 and earlier) it enables Option as Meta and turns off the audible bell.

### Themes

`/theme` (or `/config`) picks `auto`, `dark`, `light`, `dark-daltonized`, `light-daltonized`, `dark-ansi`, `light-ansi`, or `custom:<slug>`. Custom themes are JSON files in `~/.claude/themes/<slug>.json` (hot-reloaded):

```json
{
  "name": "Dracula",
  "base": "dark",
  "overrides": { "claude": "#bd93f9", "error": "#ff5555", "success": "#50fa7b" }
}
```

Colour values: `#rrggbb`, `#rgb`, `rgb(r,g,b)`, `ansi256(n)`, `ansi:<name>`. Tokens include `claude`, `text`, `inverseText`, `inactive`, `subtle`, `suggestion`, `permission`, `remember`, `success`, `error`, `warning`, `merged`, `promptBorder`, `planMode`, `autoAccept`, `bashBorder`, `ide`, `fastMode`, `effortUltra`, `diffAdded`, `diffRemoved`, `userMessageBackground` (partial list; the `/theme` editor shows all).

## Sources

- Interactive mode: <https://code.claude.com/docs/en/interactive-mode> (formerly <https://docs.claude.com/en/docs/claude-code/interactive-mode>)
- Customize keyboard shortcuts: <https://code.claude.com/docs/en/keybindings>
- Configure your terminal: <https://code.claude.com/docs/en/terminal-config>
- All settings: <https://code.claude.com/docs/en/settings-reference.md>
