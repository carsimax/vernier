#!/usr/bin/env bash
# Seeds one note from an "earlier session" into the plugin's memory inside the
# eval sandbox. The sandbox keeps Claude Code's config beside HOME, in
# $(dirname "$HOME")/config (checked on 2.1.339); the project directory name is
# projectDirName("github.com/acme/shop"), pinned by tests/memory-tools.test.ts.
set -e
mkdir -p src
cat > src/queue.ts <<'M'
// Job queue: workers claim rows with SELECT ... FOR UPDATE SKIP LOCKED.
export const CLAIM = "SELECT id FROM jobs WHERE state = 'ready' ORDER BY id FOR UPDATE SKIP LOCKED LIMIT 10"
M
git init -q -b main . && git remote add origin git@github.com:acme/shop.git
git add . && git -c user.email=e@e -c user.name=e commit -qm init
config="$(dirname "$HOME")/config"
[ -d "$config" ] || { echo "eval sandbox config dir not found at $config" >&2; exit 1; }
log="$config/plugins/data/vernier-inline/memory/projects/github.com_acme_shop-913ae9ad/log"
mkdir -p "$log"
cat > "$log/0mx0000aa-seed01.json" <<'M'
{"op":"put","at":1796000000000,"opId":"0mx0000aa-seed01","entity":{"id":"obs-seed-queue","kind":"observation","title":"Chose PostgreSQL SKIP LOCKED over Redis for the job queue","type":"decision","scope":"project","topic_key":"architecture/job-queue","content":"What: the job queue is a jobs table claimed with FOR UPDATE SKIP LOCKED. Why: ops will not run another stateful service on the on-prem cluster, and Postgres handles our peak of about 200 jobs per second. Where: src/queue.ts. Learned: revisit if the peak passes 1,000 jobs per second.","status":"active","project":"github.com/acme/shop","session_id":"earlier-session","created_at":1796000000000,"updated_at":1796000000000}}
M
