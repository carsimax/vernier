#!/usr/bin/env bash
set -e
mkdir -p src
echo "placeholder" > src/keep.txt
mkdir -p odd/tasks
printf '# Hello\n\n## Tasks\n\n- T1: create src/hello.txt containing "hello".\n' > odd/tasks/hello.md
git init -q . && git add . && git -c user.email=e@e -c user.name=e commit -qm init
