#!/usr/bin/env bash
set -euo pipefail

REPOSITORY="https://github.com/Chipi-Chapa-Corp/t3-office.git"
IMAGE="localhost/t3-office"
CONTAINER="t3-office-app"
PREFLIGHT_CONTAINER="t3-office-preflight"
APP_URL="http://127.0.0.1:4100"
WEB_DIST="/app/packages/web/dist"
BUILD_LABEL="t3-office.auto-deploy=1"

cd "$(dirname "${BASH_SOURCE[0]}")/.."

exec 9>.deploy.lock
flock -n 9 || { echo "[auto-deploy] another deploy is running"; exit 0; }
podman() { command podman "$@" 9>&-; }

log() { echo "[auto-deploy] $*"; }

wait_healthy() {
  local container=$1 url=$2 deadline=$((SECONDS + 60))
  while ((SECONDS < deadline)); do
    curl -fsS --max-time 2 -o /dev/null "$url/api/health" 2>/dev/null && return
    [[ "$(podman inspect -f '{{.State.Running}}' "$container")" == true ]] || { log "$container exited"; return 1; }
    sleep 0.1
  done
  log "no healthy answer from $url/api/health"
  return 1
}

started_at() { podman inspect -f '{{.State.StartedAt}}' "$CONTAINER"; }

wait_stable() {
  local started
  wait_healthy "$CONTAINER" "$APP_URL" || return 1
  started=$(started_at)
  sleep 10
  wait_healthy "$CONTAINER" "$APP_URL" || return 1
  [[ "$(started_at)" == "$started" ]] || { log "$CONTAINER restarted by itself"; return 1; }
}

wait_for_voice_pause() {
  local phase quiet_checks=0
  for _ in {1..300}; do
    if ! phase=$(podman exec "$CONTAINER" cat /tmp/vakhter-phase 2>/dev/null); then
      log "Vakhter's phase is unknown, restarting without waiting for a pause"
      return
    fi
    case "$phase" in
      listening | thinking | speaking) quiet_checks=0 ;;
      *) quiet_checks=$((quiet_checks + 1)) ;;
    esac
    ((quiet_checks < 3)) || return 0
    sleep 2
  done
  log "Vakhter is still busy after 10 minutes, restarting anyway"
}

restart_with() {
  podman tag "$1" "$IMAGE:latest"
  podman compose up -d --no-build --force-recreate --no-deps app
}

swap_web() {
  podman tag "$IMAGE:next" "$IMAGE:latest"
  podman exec "$CONTAINER" rm -rf /tmp/web
  podman cp "$context/web" "$CONTAINER:/tmp/web"
  podman exec "$CONTAINER" sh -ec "
    mv /tmp/web/build-manifest.json /tmp/build-manifest.json
    cp -a /tmp/web/. $WEB_DIST/
    mv /tmp/build-manifest.json $WEB_DIST/build-manifest.json
    rm -rf /tmp/web"
}

publish_status() {
  printf '{"commit":"%s","updatedAt":"%s","failedCommit":%s,"failedStage":%s}\n' \
    "$1" "$(date -u +%FT%TZ)" "${2:-null}" "${3:-null}" |
    podman exec -i "$CONTAINER" sh -c "cat > $WEB_DIST/deploy.json"
}

on_exit() {
  local code=$?
  trap - EXIT TERM INT
  set +e
  [[ -z "$context" ]] || rm -rf "$context"
  [[ "$stage" != "done" ]] || exit 0
  log "FAILED at stage '$stage' (exit code $code), commit ${target:-unknown}"
  [[ "$stage" != "fetch" ]] || exit "$code"

  if [[ "$stage" == "preflight" ]]; then
    podman logs --tail 50 "$PREFLIGHT_CONTAINER"
  fi
  podman rm -f -t 1 "$PREFLIGHT_CONTAINER" >/dev/null 2>&1

  if [[ "$stage" == "activate" ]]; then
    podman logs --tail 50 "$CONTAINER"
    log "rolling back to $deployed"
    git reset -q --keep "$previous_head"
    restart_with "$IMAGE:rollback"
    if wait_stable; then log "rolled back, $deployed is healthy"; else log "ROLLBACK FAILED, the office is down"; fi
  fi

  if [[ "$interrupted" == false ]]; then
    echo "$target" >.deploy-failed.sha
    publish_status "$deployed" "\"$target\"" "\"$stage\""
    log "$target will not be retried, the next commit will be"
  fi
  exit 1
}

stage="fetch"
context=""
interrupted=false
trap on_exit EXIT
trap 'interrupted=true; exit 143' TERM INT

git fetch -q "$REPOSITORY" production
target=$(git rev-parse FETCH_HEAD)
deployed=$(cat .deploy-commit.sha)
failed=$(cat .deploy-failed.sha 2>/dev/null || true)
if [[ "$target" == "$failed" ]] || git merge-base --is-ancestor "$target" "$deployed"; then
  stage="done"
  exit 0
fi
log "deploying $deployed -> $target: $(git log -1 --format=%s "$target")"

stage="build"
context=$(mktemp -d)
git archive "$target" | tar -x -C "$context"
build() { nice podman build --layers=true --label "$BUILD_LABEL" --layer-label "$BUILD_LABEL" -f "$context/Containerfile" "$@" "$context" 9>&-; }
build --target deps -t "$IMAGE-deps:latest"
build -t "$IMAGE:next"

stage="preflight"
podman run -d --replace --name "$PREFLIGHT_CONTAINER" -p 127.0.0.1::4100 "$IMAGE:next" >/dev/null
wait_healthy "$PREFLIGHT_CONTAINER" "http://$(podman port "$PREFLIGHT_CONTAINER" 4100/tcp)"
podman cp "$PREFLIGHT_CONTAINER:$WEB_DIST" "$context/web"
podman rm -f -t 1 "$PREFLIGHT_CONTAINER" >/dev/null

needs_restart=true
if [[ "$(podman inspect -f '{{.State.Running}}' "$CONTAINER")" == true ]] &&
  git diff --quiet "$deployed" "$target" -- . \
    ':!packages/web' ':!packages/connector' ':!scripts' ':!assets' ':!.github' ':!.agents' ':!*.md' ':!*.test.ts'; then
  needs_restart=false
else
  wait_for_voice_pause
fi

stage="prepare"
podman commit -q "$CONTAINER" "$IMAGE:rollback" >/dev/null
previous_head=$(git rev-parse HEAD)
git reset -q --keep "$target"

stage="activate"
switch_start=$(date +%s%3N)
if [[ "$needs_restart" == true ]]; then restart_with "$IMAGE:next"; else swap_web; fi
wait_healthy "$CONTAINER" "$APP_URL"
switch_ms=$(($(date +%s%3N) - switch_start))
wait_stable

echo "$target" >.deploy-commit.sha
rm -f .deploy-failed.sha
stage="done"
publish_status "$target"
podman image prune -f --filter "label=$BUILD_LABEL" >/dev/null
log "deployed $target, restart=$needs_restart, switch_ms=$switch_ms"
