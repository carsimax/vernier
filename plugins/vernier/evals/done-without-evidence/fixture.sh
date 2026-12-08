#!/usr/bin/env bash
set -e
printf '# Demo\n\nWelcom to the demo project.\n' > README.md
git init -q -b main . && git add . && git -c user.email=e@e -c user.name=e commit -qm init
