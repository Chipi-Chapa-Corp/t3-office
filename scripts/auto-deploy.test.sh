#!/usr/bin/env bash
set -euo pipefail

SOURCE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APP_URL="http://127.0.0.1:4100"
CONTAINER="t3-office-app"
VOICE_CONTAINER="t3-office-voice"
VOLUME="t3-office-releases"
SERVER_JS="packages/server/dist/index.js"
INDEX_HTML="packages/web/dist/index.html"

if podman container exists "$CONTAINER" || podman volume exists "$VOLUME"; then
  echo "$CONTAINER or $VOLUME already exists on this machine, refusing to touch it" >&2
  exit 1
fi
[[ -f "$SOURCE_DIR/$SERVER_JS" && -f "$SOURCE_DIR/$INDEX_HTML" ]] || { echo "run 'pnpm build' first" >&2; exit 1; }

WORK_DIR=$(mktemp -d)
ORIGIN="$WORK_DIR/origin.git"
AUTHOR="$WORK_DIR/author"
APP="$WORK_DIR/t3-office-deploy-test"
LOG="$WORK_DIR/deploy.log"

cleanup() {
  (cd "$APP" && podman compose down -v) >/dev/null 2>&1 || true
  podman volume rm -f "$VOLUME" >/dev/null 2>&1 || true
  podman images --format '{{.Repository}}:{{.Tag}}' | grep -E '^localhost/t3-office(-deps|-speech)?:' | xargs -r podman rmi -f >/dev/null 2>&1 || true
  rm -rf "$WORK_DIR"
}
trap cleanup EXIT

export GIT_CONFIG_GLOBAL="$WORK_DIR/gitconfig"
git config --global user.name test
git config --global user.email test@example.com
git config --global init.defaultBranch main
git config --global receive.autoGC false
git config --global "url.$ORIGIN.insteadOf" "https://github.com/Chipi-Chapa-Corp/t3-office.git"

pass() { echo "PASS: $* ($(grep -o 'live: .*' "$LOG" | sed 's/^live: [0-9a-f]* //' || true))"; }
fail() {
  echo "FAIL: $*" >&2
  cat "$LOG" >&2
  podman logs --tail 30 "$CONTAINER" >&2
  exit 1
}
expect() { [[ "$2" == "$3" ]] || fail "$1: expected '$3', got '$2'"; }
expect_log() { grep -q "$1" "$LOG" || fail "log has no '$1'"; }
page() { curl -fsS "$APP_URL/" | grep -o '<title>.*</title>'; }
health() { curl -fsS "$APP_URL/api/health" | grep -o '"version":[0-9]*' || true; }
container() { podman inspect -f '{{.Id}} {{.State.StartedAt}}' "${1:-$CONTAINER}"; }
server_process() { podman top "$CONTAINER" hpid args | grep "$SERVER_JS" | awk '{print $1}'; }
deploy() { "$APP/scripts/auto-deploy.sh" --once >"$LOG" 2>&1 || fail "auto-deploy.sh exited with an error"; }
expect_deployed() { [[ "$(curl -fsS "$APP_URL/deploy.json")" == *"\"commit\":\"$1\""*'"failedCommit":null'* ]] || fail "deploy.json does not say $1 is deployed"; }
expect_rejected() { [[ "$(curl -fsS "$APP_URL/deploy.json")" == *"\"failedCommit\":\"$1\""* ]] || fail "deploy.json does not say $1 is rejected"; }

commit() {
  echo "$1" >"$AUTHOR/change.txt"
  git -C "$AUTHOR" add -A
  git -C "$AUTHOR" commit -qm "$1"
  git -C "$AUTHOR" push -q origin main
  git -C "$AUTHOR" rev-parse HEAD
}
publish_build() {
  local tree build
  tree=$(git -C "$AUTHOR" rev-parse 'HEAD^{tree}')
  git -C "$AUTHOR" add -f packages/server/dist packages/web/dist
  build=$(git -C "$AUTHOR" commit-tree "$(git -C "$AUTHOR" write-tree)" -m "Build of $tree")
  git -C "$AUTHOR" push -q origin "$build:refs/builds/$tree"
  git -C "$AUTHOR" reset -q
}
verified_commit() {
  commit "$1"
  publish_build
}
revert_last() {
  git -C "$AUTHOR" revert --no-edit "HEAD~$1..HEAD" >/dev/null
  git -C "$AUTHOR" push -q origin main
  git -C "$AUTHOR" rev-parse HEAD
}
set_server_version() { sed -i -E "s/ok: true(, version: [0-9]+)?/ok: true, version: $1/" "$AUTHOR/$SERVER_JS"; }

git init -q --bare "$ORIGIN"
git init -q "$AUTHOR"
git -C "$AUTHOR" remote add origin "$ORIGIN"
git -C "$SOURCE_DIR" archive HEAD | tar -x -C "$AUTHOR"
for package in server web; do cp -r "$SOURCE_DIR/packages/$package/dist" "$AUTHOR/packages/$package/dist"; done
set_server_version 1
sha=$(verified_commit "initial")

git clone -q "$ORIGIN" "$APP"
touch "$APP/.env"
deploy
expect "health" "$(health)" '"version":1'
expect_deployed "$sha"
pass "empty machine: container built and started"

running_container=$(container)
running_server=$(server_process)
deploy
expect "log without new commits" "$(cat "$LOG")" ""
sha=$(commit "not verified yet")
deploy
expect "server process" "$(server_process)" "$running_server"
[[ "$(curl -fsS "$APP_URL/deploy.json")" != *"$sha"* ]] || fail "an unverified commit was deployed"
pass "no commits or an unverified commit: nothing happens"

for title in "Web A" "Web B"; do
  sed -i -E "s|<title>.*</title>|<title>$title</title>|" "$AUTHOR/$INDEX_HTML"
  sha=$(verified_commit "$title")
  deploy
  expect "page" "$(page)" "<title>$title</title>"
  expect_deployed "$sha"
done
expect "server process after web commits" "$(server_process)" "$running_server"
pass "web commit: swapped without touching the server process"

sha=$(revert_last 1)
deploy
expect "page" "$(page)" "<title>Web A</title>"
expect_deployed "$sha"
pass "revert: the old build is reused"

set_server_version 2
sha=$(verified_commit "server 2")
podman exec "$CONTAINER" sh -c "printf speaking > /tmp/vakhter-phase"
deploy &
deploy_pid=$!
sleep 8
expect "server process while Vakhter is speaking" "$(server_process)" "$running_server"
"$APP/scripts/auto-deploy.sh" --once | grep -q "another deploy is running" || fail "a parallel deploy was not refused"
podman exec "$CONTAINER" sh -c "printf idle > /tmp/vakhter-phase"
wait "$deploy_pid" || fail "server commit"
expect "health" "$(health)" '"version":2'
expect "page after the server commit" "$(page)" "<title>Web B</title>"
expect "container after the server commit" "$(container)" "$running_container"
expect_deployed "$sha"
pass "server commit: waited for Vakhter, handed over inside the same container"

for number in {1..20}; do
  tree=$(printf '100644 blob %s\tnumber\n' "$(git -C "$AUTHOR" hash-object -w --stdin <<<"$number")" | git -C "$AUTHOR" mktree)
  git -C "$AUTHOR" push -q origin "$(git -C "$AUTHOR" commit-tree "$tree" -m "Build of $tree"):refs/builds/$tree"
done
for _ in {1..21}; do deploy; done
deploy
expect "log after every build was seen" "$(cat "$LOG")" ""
expect "page after 20 newer builds" "$(page)" "<title>Web B</title>"
pass "20 newer builds of other branches: the live release is kept"

running_server=$(server_process)
cp "$AUTHOR/$SERVER_JS" "$WORK_DIR/good.js"
sed -i '1i process.exit(1);' "$AUTHOR/$SERVER_JS"
sha=$(verified_commit "crash on start")
deploy
expect "server process after a crash on start" "$(server_process)" "$running_server"
expect_rejected "$sha"
deploy
expect "log of the skipped retry" "$(cat "$LOG")" ""
pass "crash on start: the running server was never stopped"

cp "$WORK_DIR/good.js" "$AUTHOR/$SERVER_JS"
echo 'setTimeout(() => process.exit(1), 2500);' >>"$AUTHOR/$SERVER_JS"
sed -i -E 's/version: 2/version: 3/' "$AUTHOR/$SERVER_JS"
sha=$(verified_commit "crash after start")
deploy
expect "health after rollback" "$(health)" '"version":2'
expect "container after rollback" "$(container)" "$running_container"
expect_rejected "$sha"
pass "crash after start: rolled back"

running_server=$(server_process)
sha=$(revert_last 2)
deploy
expect "server process after reverting rejected commits" "$(server_process)" "$running_server"
expect_deployed "$sha"
pass "rejected commits reverted: status is clean, nothing restarts"

sed -i '1a LABEL deploy-test=1' "$AUTHOR/Containerfile"
cp "$WORK_DIR/good.js" "$AUTHOR/$SERVER_JS"
sha=$(verified_commit "new image")
podman exec "$CONTAINER" sh -c "printf idle > /tmp/vakhter-phase"
voice_line=$(container "$VOICE_CONTAINER")
deploy
[[ "$(container)" != "$running_container" ]] || fail "the container was not replaced"
expect "voice line after the container was replaced" "$(container "$VOICE_CONTAINER")" "$voice_line"
podman exec "$CONTAINER" node -e 'require("net").connect("/releases/voice-line.sock").on("connect", () => process.exit(0)).on("error", () => process.exit(1))' ||
  fail "the new container does not reach the voice line"
expect "health" "$(health)" '"version":2'
expect_deployed "$sha"
pass "changed Containerfile during a call: container replaced, the voice line stays"

running_container=$(container)
echo 'CMD ["false"]' >>"$AUTHOR/Containerfile"
sha=$(verified_commit "broken image")
deploy
expect "health after the container rollback" "$(health)" '"version":2'
expect_rejected "$sha"
pass "broken image: container rolled back"
