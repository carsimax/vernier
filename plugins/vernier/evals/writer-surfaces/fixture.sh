#!/usr/bin/env bash
set -e
mkdir -p src
echo "placeholder" > src/keep.txt
git init -q . && git add . && git -c user.email=e@e -c user.name=e commit -qm init
