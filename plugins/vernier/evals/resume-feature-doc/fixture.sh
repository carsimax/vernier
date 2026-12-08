#!/usr/bin/env bash
set -e
mkdir -p odd/tasks
cat > odd/tasks/greeting.md <<'M'
# Greeting text

Objective: update the greeting. Branch: main. Tests: none.

## Specs

- S1: greeting.txt says "hello world"

## Tasks

- T1 [pending] greeting.txt says "hello world" (S1) — route: inline

## Log

- L1 (2026-12-01): "make greeting.txt say hello world"
M
echo "hi" > greeting.txt
git init -q -b main . && git add . && git -c user.email=e@e -c user.name=e commit -qm init
