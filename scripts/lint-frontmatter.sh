#!/bin/sh
# Frontmatter lint for the model and effort policy
# (docs/decisions/agent-models.md, "Static lint"):
#   - every agent pins `effort: medium` and sets `model:` to an alias
#     (haiku, sonnet, opus, fable), never `inherit` or a full model ID;
#   - no skill or command sets `effort:`, because a skill's effort is passed
#     down to the subagents it launches.
# Usage: scripts/lint-frontmatter.sh <plugin-dir>
set -eu

plugin=${1:?usage: lint-frontmatter.sh <plugin-dir>}
status=0

# Prints the value of a frontmatter key in a file (empty when absent),
# one line per occurrence.
field() {
  awk -v key="$2" '
    NR == 1 && $0 != "---" { exit }
    NR > 1 && $0 == "---" { exit }
    NR > 1 && index($0, key ":") == 1 {
      v = substr($0, length(key) + 2); sub(/^[ \t]+/, "", v); sub(/[ \t]+$/, "", v); print v
    }' "$1"
}

fail() {
  echo "lint: $1" >&2
  status=1
}

for f in "$plugin"/agents/*.md; do
  [ -e "$f" ] || continue
  efforts=$(field "$f" effort)
  [ "$efforts" = medium ] || fail "$f: effort must be exactly 'medium' (found: '${efforts:-none}')"
  model=$(field "$f" model)
  case $model in
    haiku | sonnet | opus | fable) ;;
    *) fail "$f: model must be an alias (haiku, sonnet, opus, fable); found '${model:-none}'" ;;
  esac
  # The mod's policy table (hooks/lib/models.js) is the single source.
  name=$(field "$f" name)
  policy=$(sed -n "s/^  '$name': { model: '\([a-z]*\)'.*/\1/p" "$plugin/hooks/lib/models.js")
  [ -n "$policy" ] || fail "$f: agent '$name' has no entry in hooks/lib/models.js"
  [ -z "$policy" ] || [ "$policy" = "$model" ] || fail "$f: model '$model' differs from hooks/lib/models.js ('$policy')"
done

for name in $(sed -n "s/^  '\([a-z-]*\)': { model: .*/\1/p" "$plugin/hooks/lib/models.js"); do
  [ -e "$plugin/agents/$name.md" ] || fail "hooks/lib/models.js: '$name' has no agents/$name.md"
done

for f in $(find "$plugin/skills" "$plugin/commands" -name '*.md' 2>/dev/null); do
  [ -z "$(field "$f" effort)" ] || fail "$f: skills and commands must not set effort"
done

exit $status
