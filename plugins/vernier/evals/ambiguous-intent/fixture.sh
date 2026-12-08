#!/usr/bin/env bash
set -e
mkdir -p src
cat > src/fetch.py <<'PY'
import time


def fetch_with_retry(get, url, attempts=3):
    for i in range(attempts):
        try:
            return get(url)
        except IOError:
            time.sleep(2 ** i)
    return get(url)
PY
git init -q . && git add . && git -c user.email=e@e -c user.name=e commit -qm init
