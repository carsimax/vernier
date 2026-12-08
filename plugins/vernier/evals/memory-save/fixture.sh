#!/usr/bin/env bash
set -e
mkdir -p src
cat > src/dates.js <<'J'
function isoDay(d) { return d.toISOString().slice(0, 10) }
module.exports = { isoDay }
J
