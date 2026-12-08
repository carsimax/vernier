#!/usr/bin/env bash
set -e
cat > README.md <<'M'
# shop

## Setup

Run `npm install`, then `npm test`.
M
echo '{ "name": "shop", "private": true, "scripts": { "test": "node --test" } }' > package.json
git init -q -b main . && git add . && git -c user.email=e@e -c user.name=e commit -qm init
