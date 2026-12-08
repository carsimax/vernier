#!/usr/bin/env bash
# Phase-1 exit check: a feature built across two sessions with a compaction in
# between. Session A plans and does T1, is compacted, then does T2. Session B
# is new and only says "sigamos": it must take T3 without redoing work.
set -u
P=${PLUGIN:-$(git -C "$(dirname "$0")" rev-parse --show-toplevel)/plugins/vernier}
E=${OUT:-$(mktemp -d)}
R=$E/repo
rm -rf "$R" "$E"/out && mkdir -p "$R"/src "$R"/test "$E"/out
cd "$R"
cat > package.json <<'J'
{ "name": "textkit", "version": "1.0.0", "type": "module", "scripts": { "test": "node --test" } }
J
cat > src/words.js <<'J'
export const countWords = (text) => text.trim().split(/\s+/).filter(Boolean).length
J
cat > test/words.test.js <<'J'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { countWords } from '../src/words.js'
test('counts words', () => assert.equal(countWords(' a b  c '), 3))
J
printf '# textkit\n\nSmall text helpers.\n' > README.md
git init -q -b main . && git add . && git -c user.email=e@e -c user.name=e commit -qm "chore: start textkit"
git config user.email e@e && git config user.name e

SID=$(uuidgen | tr 'A-Z' 'a-z')
run() { # name, then claude args
  local name=$1; shift
  claude -p --plugin-dir "$P" --permission-mode acceptEdits \
    --allowedTools "Bash(git:*) Bash(npm:*) Bash(node:*) Bash(ls:*) Bash(cat:*) Bash(mkdir:*)" \
    --output-format stream-json --verbose "$@" > "$E/out/$name.jsonl" 2> "$E/out/$name.err"
  echo "== $name exit=$? $(git -C "$R" log --oneline | wc -l | tr -d ' ') commits, branch $(git -C "$R" branch --show-current)"
}

run a1 --session-id "$SID" "Quiero agregar a textkit un validador de contraseñas. Lo vamos a hacer en varias sesiones, así que llévalo con seguimiento. Requisitos: (1) checkPassword(pw) devuelve la lista de reglas que fallan: 'length' si tiene menos de 12 caracteres, 'digit' si no tiene ningún número; (2) una regla 'common' que falla si la contraseña, en minúsculas, está en una lista corta de contraseñas comunes (password, qwerty, 123456789012, letmein); (3) documenta la función en el README. Trabaja en una rama, con tests primero y un commit por unidad. Por hoy haz solo la primera unidad y detente."
run a2 --resume "$SID" "/compact"
run a3 --resume "$SID" "Sigue con la siguiente unidad y detente al terminarla."
run b1 "sigamos con lo del validador de contraseñas"

echo "== final state"
git -C "$R" log --oneline --all
git -C "$R" status --short
ls "$R"/odd/tasks 2>/dev/null && cat "$R"/odd/tasks/*.md
(cd "$R" && npm test 2>&1 | grep -E "^# (pass|fail)")
