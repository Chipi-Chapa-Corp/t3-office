#!/usr/bin/env bash
set -euo pipefail

SOURCE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APP_URL="http://127.0.0.1:4100"
CONTAINER="t3-office-app"

if podman container exists "$CONTAINER"; then
  echo "$CONTAINER already exists on this machine, refusing to touch it" >&2
  exit 1
fi

WORK_DIR=$(mktemp -d)
ORIGIN="$WORK_DIR/origin.git"
AUTHOR="$WORK_DIR/author"
APP="$WORK_DIR/t3-office-deploy-test"

cleanup() {
  podman rm -f -t 1 "$CONTAINER" t3-office-preflight >/dev/null 2>&1 || true
  podman volume rm t3-office-deploy-test_t3-office-data >/dev/null 2>&1 || true
  podman network rm t3-office-deploy-test_default >/dev/null 2>&1 || true
  podman rmi -f localhost/t3-office:{latest,next,rollback} localhost/t3-office-deps:latest >/dev/null 2>&1 || true
  rm -rf "$WORK_DIR"
}
trap cleanup EXIT

export GIT_CONFIG_GLOBAL="$WORK_DIR/gitconfig"
git config --global user.name test
git config --global user.email test@example.com
git config --global init.defaultBranch main
git config --global "url.$ORIGIN.insteadOf" "https://github.com/Chipi-Chapa-Corp/t3-office.git"

pass() { echo "PASS: $*"; }
fail() {
  echo "FAIL: $*" >&2
  cat "$WORK_DIR/deploy.log" >&2
  exit 1
}
expect() { [[ "$2" == "$3" ]] || fail "$1: expected '$3', got '$2'"; }
expect_log() { grep -q "$1" "$WORK_DIR/deploy.log" || fail "log has no '$1'"; }
instance() { podman inspect -f '{{.Id}} {{.State.StartedAt}}' "$CONTAINER"; }
deploy() { "$APP/scripts/auto-deploy.sh" >"$WORK_DIR/deploy.log" 2>&1; }
commit() {
  git -C "$AUTHOR" add -A
  git -C "$AUTHOR" commit -qm "$1"
  git -C "$AUTHOR" push -q origin main main:production
  git -C "$AUTHOR" rev-parse HEAD
}

git init -q --bare "$ORIGIN"
git clone -q "$ORIGIN" "$AUTHOR" 2>/dev/null
mkdir -p "$AUTHOR/scripts" "$AUTHOR/packages/server" "$AUTHOR/packages/web/dist"
cp "$SOURCE_DIR/compose.yml" "$SOURCE_DIR/.gitignore" "$SOURCE_DIR/.dockerignore" "$AUTHOR/"
cp "$SOURCE_DIR/scripts/auto-deploy.sh" "$AUTHOR/scripts/"
sed -i '/^dist$/d' "$AUTHOR/.gitignore"
sed -i '/dist$/d' "$AUTHOR/.dockerignore"
cat >"$AUTHOR/Containerfile" <<'FILE'
FROM docker.io/library/node:22-slim AS deps
WORKDIR /app
FROM deps
COPY packages ./packages
CMD ["node", "packages/server/index.js"]
FILE
cat >"$AUTHOR/packages/server/index.js" <<'FILE'
const fs = require("node:fs");
const dist = "/app/packages/web/dist";
require("node:http").createServer((req, res) => {
  if (req.url === "/api/health") return res.end("{\"ok\":true}");
  if (req.url === "/api/vakhter/status") {
    return res.end(JSON.stringify({ phase: fs.existsSync("/tmp/speaking") ? "speaking" : "idle" }));
  }
  if (req.url === "/server-version") return res.end("v1");
  res.end(fs.readFileSync(dist + (req.url === "/" ? "/index.html" : req.url)));
}).listen(4100);
process.on("SIGTERM", () => process.exit(0));
FILE
echo web-v1 >"$AUTHOR/packages/web/dist/index.html"
echo '{"buildId":"1"}' >"$AUTHOR/packages/web/dist/build-manifest.json"
sha_initial=$(commit "initial")

git clone -q "$ORIGIN" "$APP"
touch "$APP/.env"
echo "$sha_initial" >"$APP/.deploy-commit.sha"
(cd "$APP" && podman build -q -t localhost/t3-office:latest -f Containerfile . && podman compose up -d --no-build --no-deps app) >/dev/null
curl -fsS --retry 30 --retry-delay 1 --retry-all-errors -o /dev/null "$APP_URL/api/health"

before=$(instance)
deploy
expect "container without new commits" "$(instance)" "$before"
expect "log without new commits" "$(cat "$WORK_DIR/deploy.log")" ""
pass "no new commits: nothing happens"

echo web-v2 >"$AUTHOR/packages/web/dist/index.html"
head -c 30M /dev/urandom >"$AUTHOR/packages/web/dist/model.bin"
sha_web=$(commit "web only")
deploy || fail "web-only deploy"
expect "page" "$(curl -fsS "$APP_URL/")" web-v2
curl -fsS "$APP_URL/model.bin" | cmp - "$AUTHOR/packages/web/dist/model.bin" || fail "large file was damaged"
expect "container after web-only deploy" "$(instance)" "$before"
[[ "$(curl -fsS "$APP_URL/deploy.json")" == *"\"commit\":\"$sha_web\""* ]] || fail "deploy.json has no $sha_web"
pass "web-only commit: swapped without a restart"

sed -i 's/"v1"/"v2"/' "$AUTHOR/packages/server/index.js"
sha_server=$(commit "server change")
podman exec "$CONTAINER" touch /tmp/speaking
deploy &
deploy_pid=$!
for _ in {1..60}; do
  podman container exists t3-office-preflight && break
  sleep 0.5
done
sleep 12
expect "container while Vakhter is speaking" "$(instance)" "$before"
"$APP/scripts/auto-deploy.sh" | grep -q "another deploy is running" || fail "parallel deploy was not refused"
podman exec "$CONTAINER" rm /tmp/speaking
wait "$deploy_pid" || fail "server deploy"
expect "server version" "$(curl -fsS "$APP_URL/server-version")" v2
expect "deployed commit" "$(cat "$APP/.deploy-commit.sha")" "$sha_server"
pass "server commit: waited for Vakhter, refused a parallel run, restarted"

before=$(instance)
sed -i '1i process.exit(1);' "$AUTHOR/packages/server/index.js"
sha_crash=$(commit "crash on start")
if deploy; then fail "crashing commit was accepted"; fi
expect_log "FAILED at stage 'preflight'"
expect "container after failed preflight" "$(instance)" "$before"
[[ "$(curl -fsS "$APP_URL/deploy.json")" == *"\"failedCommit\":\"$sha_crash\""* ]] || fail "deploy.json has no failed commit"
deploy || fail "failed commit was retried"
expect "log of the skipped retry" "$(cat "$WORK_DIR/deploy.log")" ""
pass "crash on start: rejected before the switch, not retried"

sed -i '1s/.*/if (process.env.T3_OFFICE_ROOM) setTimeout(() => process.exit(1), 3000);/' "$AUTHOR/packages/server/index.js"
sed -i 's/"v2"/"v3"/' "$AUTHOR/packages/server/index.js"
commit "crash with production settings" >/dev/null
if deploy; then fail "commit unhealthy in production was accepted"; fi
expect_log "rolled back, $sha_server is healthy"
expect "server version after rollback" "$(curl -fsS "$APP_URL/server-version")" v2
expect "page after rollback" "$(curl -fsS "$APP_URL/")" web-v2
expect "checkout after rollback" "$(git -C "$APP" rev-parse HEAD)" "$sha_server"
pass "unhealthy after the switch: rolled back to the previous version"

sed -i '1d' "$AUTHOR/packages/server/index.js"
sha_fix=$(commit "fix")
deploy || fail "deploy after a failure"
expect "server version after the fix" "$(curl -fsS "$APP_URL/server-version")" v3
expect "deployed commit after the fix" "$(cat "$APP/.deploy-commit.sha")" "$sha_fix"
[[ ! -e "$APP/.deploy-failed.sha" ]] || fail "failure mark was not cleared"
pass "next good commit: deployed"
