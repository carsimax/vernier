#!/bin/sh
# Vernier's checks. Run from anywhere inside the repository.
#
#   scripts/check.sh          validate, mod tests, instruction digest lock
#   scripts/check.sh --eval   also the prompt-behaviour eval suite (real model
#                             calls: it costs usage)
set -eu

root=$(git rev-parse --show-toplevel)
cd "$root"
plugin=plugins/vernier

run_evals=0
for arg in "$@"; do
  case $arg in
    --eval) run_evals=1 ;;
    *) echo "check.sh: unknown argument: $arg" >&2; exit 2 ;;
  esac
done

echo '== validate marketplace and plugin'
claude plugin validate --strict . >/dev/null
claude plugin validate --strict "$plugin" >/dev/null
echo 'ok'

echo '== frontmatter lint (model and effort policy)'
scripts/lint-frontmatter.sh "$plugin"
echo 'ok'

echo '== mod tests'
claude plugin test "$plugin"

# The instruction core is injected verbatim by the SessionStart hook
# (hooks/hooks.json runs `cat instructions/core.md`). Any edit to it must be
# deliberate: it fails here until tests/core.lock is updated in the same commit.
echo '== instruction digest lock'
core="$plugin/instructions/core.md"
grep -q '"${CLAUDE_PLUGIN_ROOT}/instructions/core.md"' "$plugin/hooks/hooks.json" || {
  echo "FAIL: hooks/hooks.json no longer injects $core" >&2
  exit 1
}
# Hook stdout is capped at 10,000 characters; keep headroom.
size=$(wc -c < "$core")
if [ "$size" -ge 8000 ]; then
  echo "FAIL: $core is $size bytes; keep it under 8000 and move detail into skills." >&2
  exit 1
fi
expected=$(cat "$plugin/tests/core.lock")
actual=$(git hash-object "$core")
if [ "$expected" != "$actual" ]; then
  echo "FAIL: $core changed (digest $actual, locked $expected)." >&2
  echo "If the change is intended, run: git hash-object $core > $plugin/tests/core.lock" >&2
  exit 1
fi
echo 'ok'

if [ "$run_evals" = 1 ]; then
  echo '== evals'
  # --scaffold runs each case's fixture.sh (files written in this repository).
  claude plugin eval "$plugin" --scaffold --allow-tools mcp__vernier__about mcp__vernier__risk_assess mcp__vernier__odd_phase mcp__vernier__odd_status mcp__vernier__mem_save mcp__vernier__mem_search mcp__vernier__mem_context mcp__vernier__mem_get mcp__vernier__mem_session_summary mcp__vernier__mem_export mcp__vernier__mem_import Edit Write Bash --ablation none --no-publish
fi
