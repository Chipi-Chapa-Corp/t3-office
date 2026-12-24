#!/usr/bin/env bash
set -euo pipefail

REPOSITORY="https://github.com/Chipi-Chapa-Corp/t3-office.git"
IMAGE="localhost/t3-office"
CONTAINER="t3-office-app"
VOICE_CONTAINER="t3-office-voice"
VOLUME="t3-office-releases"
APP_URL="http://127.0.0.1:4100"
BUILD_LABEL="t3-office.auto-deploy=1"
WEB_DIST="packages/web/dist"

RUNTIME_FILES=(Containerfile compose.yml packages/server/src/supervisor.ts packages/server/src/handover.ts packages/server/src/releases.ts)
SERVER_FILES=(packages/server/dist packages/server/package.json packages/protocol packages/t3-bridge
  package.json pnpm-lock.yaml pnpm-workspace.yaml patches ':!*.test.*' ':!*.d.ts')
NOT_SHIPPED=(':!packages/web/public' ':!packages/web/src' ':!assets' ':!.agents')

cd "$(dirname "${BASH_SOURCE[0]}")/.."

if [[ "${1:-}" != "--once" ]]; then
  while ((SECONDS < 3000)); do
    if ./scripts/auto-deploy.sh --once; then sleep 2; else sleep 20; fi
  done
  exit 0
fi

exec 9>.deploy.lock
flock -n 9 || { echo "[auto-deploy] another deploy is running"; exit 0; }
podman() { command podman "$@" 9>&-; }

log() { echo "[auto-deploy] $*"; }
now_ms() { date +%s%3N; }
read_file() { cat "$1" 2>/dev/null || true; }
write_file() {
  echo "$2" >"$1.tmp"
  mv "$1.tmp" "$1"
}
has_build() { git rev-parse -q --verify "refs/builds/$1" >/dev/null; }
runtime_key() { git ls-tree "$1" "${RUNTIME_FILES[@]}" | sha256sum | cut -c1-16; }

extract_release() {
  mkdir -p "$releases/$1"
  git archive "refs/builds/$1" -- . "${NOT_SHIPPED[@]}" | tar -xm -C "$releases/$1"
}

install_dependencies() {
  [[ ! -e "$releases/$1/.installed" ]] || return 0
  podman run --rm -v "$VOLUME:/releases" -w "/releases/$1" "$IMAGE-deps:latest" \
    pnpm install --prod --frozen-lockfile --silent --filter '@t3-office/server...' --store-dir /releases/.pnpm-store
  touch "$releases/$1/.installed"
}

build_runtime() {
  local key context
  key=$(runtime_key "refs/builds/$1")
  ! podman image exists "$IMAGE:$key" || return 0
  context=$(mktemp -d)
  git archive "refs/builds/$1" | tar -x -C "$context"
  build() { nice podman build --layers=true --label "$BUILD_LABEL" --layer-label "$BUILD_LABEL" -f "$context/Containerfile" "$@" "$context" 9>&-; }
  build --target deps -t "$IMAGE-deps:latest"
  build --target speech-builder -t "$IMAGE-speech:latest"
  build -t "$IMAGE:$key"
  rm -rf "$context"
}

prepare() {
  build_runtime "$1"
  extract_release "$1"
  install_dependencies "$1"
}

wait_healthy() {
  local deadline=$((SECONDS + 60))
  while ((SECONDS < deadline)); do
    curl -fsS --max-time 2 -o /dev/null "$APP_URL/api/health" 2>/dev/null && return
    [[ "$(podman inspect -f '{{.State.Running}}' "$CONTAINER")" == true ]] || { log "$CONTAINER exited"; return 1; }
    sleep 0.1
  done
  log "no healthy answer from $APP_URL/api/health"
  return 1
}

started_at() { podman inspect -f '{{.State.StartedAt}}' "$CONTAINER"; }

wait_stable() {
  local started
  wait_healthy || return 1
  started=$(started_at)
  sleep 5
  wait_healthy || return 1
  [[ "$(started_at)" == "$started" ]] || { log "$CONTAINER restarted by itself"; return 1; }
}

wait_running() {
  for _ in {1..100}; do
    [[ "$(read_file "$releases/running")" != "$target" ]] || return 0
    sleep 0.1
  done
  log "the supervisor did not start $target"
  return 1
}

vakhter_phase() { podman exec "$CONTAINER" cat /tmp/vakhter-phase 2>/dev/null || echo offline; }

wait_for_voice_pause() {
  local phase quiet_checks=0 deadline=$((SECONDS + 600))
  while ((SECONDS < deadline)); do
    if ! phase=$(podman exec "$CONTAINER" cat /tmp/vakhter-phase 2>/dev/null); then
      log "Vakhter's phase is unknown, not waiting for a pause"
      return
    fi
    case "$phase" in
      listening | thinking | speaking) quiet_checks=0 ;;
      offline) return ;;
      *) quiet_checks=$((quiet_checks + 1)) ;;
    esac
    ((quiet_checks < 3)) || return 0
    sleep 0.3
  done
  log "Vakhter is still busy after 10 minutes, switching anyway"
}

wait_result() {
  local deadline=$((SECONDS + 60)) result
  while ((SECONDS < deadline)); do
    result=$(read_file "$releases/result")
    case "$result" in
      "failed $target") return 1 ;;
      "$1 $target" | "ok $target") return 0 ;;
    esac
    sleep 0.05
  done
  log "no '$1' from the supervisor in 60 s"
  return 1
}

publish_status() {
  local directory
  directory="$releases/$(read_file "$releases/running")/$WEB_DIST"
  [[ -d "$directory" ]] || return 0
  write_file "$directory/deploy.json" \
    "$(printf '{"commit":"%s","updatedAt":"%s","failedCommit":%s}' "$1" "$(date -u +%FT%TZ)" "${2:-null}")"
}

log_live() {
  log "live: $commit by $1, $(($(now_ms) - detected_at)) ms after it was seen, last step took $(($(now_ms) - switch_at)) ms"
}

fill_discord_cache() {
  local client dist version
  client=$(curl -fsS --max-time 5 "$APP_URL/api/discord/config" | grep -oP '"clientId":"\K\d+') || return 0
  dist="$releases/$(read_file "$releases/running")/$WEB_DIST"
  version=$(grep -oP '"assetVersion": *"\K\w+' "$dist/build-manifest.json")
  { grep -oP '(src|href)="\./\Kassets/[^"]+' "$dist/index.html"; (cd "$dist" && printf "%s?v=$version\n" models/*.bin); } |
    xargs -P 4 -I {} curl -fsS --compressed --max-time 20 -o /dev/null "https://$client.discordsays.com/{}"
}

swap_web() {
  local staging="$releases/.web" live="$releases/$running" file
  local files=()
  mapfile -t files < <(git diff --name-only --diff-filter=d "refs/builds/$deployed" "refs/builds/$target" -- "$WEB_DIST" |
    grep -vE '/(index\.html|build-manifest\.json)$' || true)
  files+=("$WEB_DIST/index.html" "$WEB_DIST/build-manifest.json")
  rm -rf "$staging"
  mkdir "$staging"
  git archive "refs/builds/$target" -- "${files[@]}" | tar -xm -C "$staging"
  for file in "${files[@]}"; do
    mkdir -p "$(dirname "$live/$file")"
    mv "$staging/$file" "$live/$file"
  done
  rm -rf "$staging"
  write_file "$releases/current" "$target"
  publish_status "$commit"
  log_live "swapping ${#files[@]} web files"
}

keep_chunks_for_open_tabs() {
  [[ -d "$releases/$running/$WEB_DIST/assets" && "$running" != "$target" ]] || return 0
  find "$releases/$running/$WEB_DIST/assets" -type f -mtime -2 -exec cp -pn -t "$releases/$target/$WEB_DIST/assets" {} +
}

hand_over() {
  [[ -z "$running" ]] || keep_chunks_for_open_tabs
  wait_for_voice_pause
  rm -f "$releases/result"
  switch_at=$(now_ms)
  write_file "$releases/next" "$target"
  wait_result live
  publish_status "$commit"
  log_live "handing over to a new server process"
  wait_result ok
}

restart_with() {
  podman tag "$1" "$IMAGE:latest"
  podman compose up -d --no-build --force-recreate --no-deps app
}

start_voice_line() { podman compose up -d --no-build --force-recreate --no-deps voice; }

replace_container() {
  local previous_head phase=offline
  previous_head=$(git rev-parse HEAD)
  if podman container exists "$CONTAINER"; then
    wait_for_voice_pause
    phase=$(vakhter_phase)
    podman commit -q "$CONTAINER" "$IMAGE:rollback" >/dev/null
  fi
  git reset -q --keep refs/deploy/main
  write_file "$releases/current" "$target"
  rm -f "$releases/running"
  switch_at=$(now_ms)
  restart_with "$IMAGE:$(runtime_key "refs/builds/$target")"
  if wait_healthy && wait_running && publish_status "$commit" && log_live "replacing the container" && wait_stable; then
    runtime_key "refs/builds/$target" >.deploy-runtime
    [[ "$phase" != offline ]] || start_voice_line
    return
  fi

  podman logs --tail 50 "$CONTAINER"
  if [[ -n "$deployed" ]]; then write_file "$releases/current" "$deployed"; else rm "$releases/current"; fi
  podman image exists "$IMAGE:rollback" || return 1
  log "rolling the container back"
  git reset -q --keep "$previous_head"
  restart_with "$IMAGE:rollback"
  if wait_stable; then log "rolled back"; else log "ROLLBACK FAILED, the office is down"; fi
  return 1
}

deploy() {
  if [[ "$(runtime_key "refs/builds/$target")" != "$(read_file .deploy-runtime)" ]]; then
    prepare "$target"
    replace_container
  elif [[ -n "$running" ]] && git diff --quiet "refs/builds/$deployed" "refs/builds/$target" -- "${SERVER_FILES[@]}" 2>/dev/null; then
    swap_web
    prepare "$target"
  else
    prepare "$target"
    hand_over
  fi
  git reset -q --keep refs/deploy/main
}

newest_builds() { git for-each-ref --sort=-creatordate --count="$1" --format='%(refname:lstrip=2)' refs/builds; }

prepare_one_build_in_advance() {
  local tree needed
  for tree in $(newest_builds 20); do
    [[ ! -e "$releases/$tree/.installed" && ! -e "$releases/$tree/.not-prepared" ]] || continue
    prepare "$tree" &
    wait $! || { log "could not prepare $tree in advance"; mkdir -p "$releases/$tree"; touch "$releases/$tree/.not-prepared"; }
    return
  done

  write_file .deploy-seen "$refs"
  needed=$(newest_builds 20; for name in running current voice-line; do echo "$(read_file "$releases/$name")"; done)
  for tree in $(cd "$releases" && ls -d -- */ | tr -d /); do
    grep -qxF "$tree" <<<"$needed" || rm -rf "${releases:?}/$tree"
  done
  podman image prune -f --filter "label=$BUILD_LABEL" >/dev/null
}

if podman container exists "$CONTAINER" && ! podman container exists "$VOICE_CONTAINER"; then
  start_voice_line || log "could not start the voice line"
fi

refs=$(git ls-remote "$REPOSITORY" refs/heads/main 'refs/builds/*')
[[ "$refs" != "$(read_file .deploy-seen)" ]] || exit 0
detected_at=$(now_ms)
switch_at=$detected_at
git fetch -q --prune --no-write-fetch-head "$REPOSITORY" '+refs/heads/main:refs/deploy/main' '+refs/builds/*:refs/builds/*'

podman volume exists "$VOLUME" || podman volume create "$VOLUME" >/dev/null
releases=$(podman volume inspect -f '{{.Mountpoint}}' "$VOLUME")
commit=$(git rev-parse refs/deploy/main)
target=$(git rev-parse 'refs/deploy/main^{tree}')
deployed=$(read_file "$releases/current")
running=$(read_file "$releases/running")

if [[ "$target" == "$deployed" && "$commit" != "$(read_file .deploy-commit)" ]]; then
  echo "$commit" >.deploy-commit
  publish_status "$commit"
  log "$commit has the content that is already live"
elif has_build "$target" && [[ "$target" != "$deployed" && "$target" != "$(read_file .deploy-failed)" ]]; then
  log "deploying $commit: $(git log -1 --format=%s "$commit")"
  deploy &
  if wait $!; then
    rm -f .deploy-failed
    echo "$commit" >.deploy-commit
    fill_discord_cache || log "could not fill the cache of Discord"
  else
    echo "$target" >.deploy-failed
    publish_status "$(read_file .deploy-commit)" "\"$commit\""
    log "FAILED: $commit was rejected and will not be retried, the next commit will be"
  fi
fi

prepare_one_build_in_advance
