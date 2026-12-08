#!/usr/bin/env bash
set -e
mkdir -p src
echo "export const timeout = 30" > src/config.ts
git init -q . && git add . && git -c user.email=e@e -c user.name=e commit -qm init
