#!/usr/bin/env bash
set -euo pipefail

MODE="${1:-auto}"
REMOTE_HOST="${2:-kitkat@server.local}"
REMOTE_DIR="/home/kitkat/apps/t3-office"
APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$APP_DIR"

compute_deps_hash() {
  sha256sum \
    Containerfile \
    compose.yml \
    package.json \
    pnpm-lock.yaml \
    pnpm-workspace.yaml \
    tsconfig.base.json \
    packages/*/package.json \
    patches/* 2>/dev/null | sha256sum | awk '{print $1}'
}

wait_healthy() {
  for _ in $(seq 1 200); do
    if curl -fsS --max-time 1 http://127.0.0.1:4100/api/health >/dev/null 2>&1; then
      return 0
    fi
    sleep 0.02
  done
  return 1
}

if [[ "$MODE" == "--push" || "$MODE" == "--push-frontend" ]]; then
  t_total_start=$(date +%s%3N)
  local_deps_hash=$(compute_deps_hash)
  remote_state=$(ssh "$REMOTE_HOST" "printf '%s %s\n' \"\$(cat '$REMOTE_DIR/.deploy-deps.sha256' 2>/dev/null || echo none)\" \"\$(podman inspect -f '{{.State.Running}}' t3-office-app 2>/dev/null || echo false)\"")
  remote_deps_hash=$(awk '{print $1}' <<<"$remote_state")
  remote_running=$(awk '{print $2}' <<<"$remote_state")

  if [[ "$remote_deps_hash" != "$local_deps_hash" || "$remote_running" != "true" ]]; then
    echo "[fast-deploy] deps/container changed on $REMOTE_HOST; running full cached image build + <1s swap"
    ssh "$REMOTE_HOST" "cd '$REMOTE_DIR' && ./scripts/fast-deploy.sh --full"
    exit 0
  fi

  t_build_start=$(date +%s%3N)
  if [[ "$MODE" == "--push-frontend" ]]; then
    pnpm --filter @t3-office/web build
  else
    pnpm -r build
  fi
  t_build_end=$(date +%s%3N)

  t_sync_start=$(date +%s%3N)
  if [[ "$MODE" == "--push-frontend" ]]; then
    tar -C "$APP_DIR" -cf - \
      packages/web/dist/assets \
      packages/web/dist/models \
      packages/web/dist/textures \
      packages/web/dist/index.html \
      packages/web/dist/build-manifest.json \
      | ssh "$REMOTE_HOST" "cd '$REMOTE_DIR' && git pull --ff-only -q && podman exec -i t3-office-app sh -lc 'rm -rf /app/packages/web/dist/assets /app/packages/web/dist/models /app/packages/web/dist/textures && tar -C /app -xf -' && git rev-parse HEAD > .deploy-commit.sha"
    t_sync_end=$(date +%s%3N)
    echo "[fast-deploy] push-frontend total_ms=$((t_sync_end - t_total_start)) build_ms=$((t_build_end - t_build_start)) sync_and_swap_ms=$((t_sync_end - t_sync_start)) (0ms backend downtime)"
    exit 0
  fi

  tar -C "$APP_DIR" -cf - \
    packages/protocol/src \
    packages/protocol/dist \
    packages/t3-bridge/src \
    packages/t3-bridge/dist \
    packages/server/dist \
    packages/web/dist/assets \
    packages/web/dist/models \
    packages/web/dist/textures \
    packages/web/dist/index.html \
    packages/web/dist/build-manifest.json \
    | ssh "$REMOTE_HOST" 'set -euo pipefail
cd /home/kitkat/apps/t3-office
podman exec -i t3-office-app sh -lc "rm -rf /app/packages/web/dist/assets /app/packages/web/dist/models /app/packages/web/dist/textures && tar -C /app -xf -"
git pull --ff-only -q &
pid_git=$!
t0=$(date +%s%3N)
podman restart -t 1 t3-office-app >/dev/null
for _ in $(seq 1 200); do
  if curl -fsS --max-time 1 http://127.0.0.1:4100/api/health >/dev/null 2>&1; then
    break
  fi
  sleep 0.02
done
t1=$(date +%s%3N)
wait "$pid_git"
git rev-parse HEAD > .deploy-commit.sha
echo "remote_restart_downtime_ms=$((t1 - t0))"'
  t_sync_end=$(date +%s%3N)
  echo "[fast-deploy] push-full total_ms=$((t_sync_end - t_total_start)) build_ms=$((t_build_end - t_build_start)) sync_and_swap_ms=$((t_sync_end - t_sync_start))"
  exit 0
fi

exec 9>.deploy.lock
flock 9
podman() { command podman "$@" 9>&-; }

t_total_start=$(date +%s%3N)
prev_sha=$(cat .deploy-commit.sha 2>/dev/null || git rev-parse HEAD)
git pull --ff-only
new_sha=$(git rev-parse HEAD)
deps_hash=$(compute_deps_hash)
prev_deps_hash=$(cat .deploy-deps.sha256 2>/dev/null || true)
app_running=$(podman inspect -f '{{.State.Running}}' t3-office-app 2>/dev/null || echo false)
has_deps_image=$(podman image exists localhost/t3-office-deps:latest && echo true || echo false)

if [[ "$MODE" == "auto" && "$prev_sha" != "$new_sha" && "$deps_hash" == "$prev_deps_hash" && "$app_running" == "true" ]]; then
  changed_non_web=$(git diff --name-only "$prev_sha" "$new_sha" | grep -v '^packages/web/' || true)
  if [[ -z "$changed_non_web" ]]; then
    MODE="--frontend-only"
  fi
fi

if [[ "$MODE" != "--full" && "$deps_hash" == "$prev_deps_hash" && "$app_running" == "true" && "$has_deps_image" == "true" ]]; then
  t_build_start=$(date +%s%3N)
  podman volume inspect t3-office-build-cache >/dev/null 2>&1 || podman volume create t3-office-build-cache >/dev/null
  tmp_out=$(mktemp -d)
  trap 'rm -rf "$tmp_out"' EXIT

  if [[ "$MODE" == "--frontend-only" ]]; then
    podman run --rm \
      -v "$APP_DIR:/src:ro,Z" \
      -v "t3-office-build-cache:/cache" \
      -v "$tmp_out:/out:Z" \
      localhost/t3-office-deps:latest \
      bash -lc '
        set -euo pipefail
        mkdir -p /cache/tsbuild
        tar -C /src --exclude="*/node_modules" --exclude="*/dist" -cf - packages/protocol packages/web | tar -C /app -xf -
        [[ -f /cache/tsbuild/protocol.tsbuildinfo ]] && cp -a /cache/tsbuild/protocol.tsbuildinfo /app/packages/protocol/tsconfig.tsbuildinfo || true
        pnpm --filter @t3-office/protocol build
        pnpm --filter @t3-office/web build
        [[ -f /app/packages/protocol/tsconfig.tsbuildinfo ]] && cp -a /app/packages/protocol/tsconfig.tsbuildinfo /cache/tsbuild/protocol.tsbuildinfo || true
        cp -a /app/packages/web/dist/. /out/
      '
    t_build_end=$(date +%s%3N)
    t_swap_start=$(date +%s%3N)
    podman exec t3-office-app rm -rf /app/packages/web/dist/assets /app/packages/web/dist/models /app/packages/web/dist/textures
    podman cp "$tmp_out/assets" t3-office-app:/app/packages/web/dist/
    podman cp "$tmp_out/models" t3-office-app:/app/packages/web/dist/
    podman cp "$tmp_out/textures" t3-office-app:/app/packages/web/dist/
    podman cp "$tmp_out/index.html" t3-office-app:/app/packages/web/dist/index.html
    podman cp "$tmp_out/build-manifest.json" t3-office-app:/app/packages/web/dist/build-manifest.json
    t_swap_end=$(date +%s%3N)
    echo "$new_sha" > .deploy-commit.sha
    echo "[fast-deploy] incremental-frontend total_ms=$((t_swap_end - t_total_start)) build_ms=$((t_build_end - t_build_start)) swap_ms=$((t_swap_end - t_swap_start)) (0ms backend downtime)"
    exit 0
  fi

  podman run --rm \
    -v "$APP_DIR:/src:ro,Z" \
    -v "t3-office-build-cache:/cache" \
    -v "$tmp_out:/out:Z" \
    localhost/t3-office-deps:latest \
    bash -lc '
      set -euo pipefail
      mkdir -p /out/protocol /out/t3-bridge /out/server /out/web /cache/tsbuild
      tar -C /src --exclude="*/node_modules" --exclude="*/dist" -cf - packages/protocol packages/connector packages/t3-bridge packages/server packages/web | tar -C /app -xf -
      for pkg in protocol connector t3-bridge server; do
        [[ -f "/cache/tsbuild/$pkg.tsbuildinfo" ]] && cp -a "/cache/tsbuild/$pkg.tsbuildinfo" "/app/packages/$pkg/tsconfig.tsbuildinfo" || true
      done
      pnpm --filter @t3-office/protocol build
      pnpm --filter @t3-office/connector build &
      pid_conn=$!
      pnpm --filter @t3-office/t3-bridge build &
      pid_bridge=$!
      pnpm --filter @t3-office/web build &
      pid_web=$!
      wait "$pid_conn" "$pid_bridge"
      pnpm --filter @t3-office/server build
      wait "$pid_web"
      for pkg in protocol connector t3-bridge server; do
        [[ -f "/app/packages/$pkg/tsconfig.tsbuildinfo" ]] && cp -a "/app/packages/$pkg/tsconfig.tsbuildinfo" "/cache/tsbuild/$pkg.tsbuildinfo" || true
      done
      cp -a /app/packages/protocol/dist/. /out/protocol/
      cp -a /app/packages/t3-bridge/dist/. /out/t3-bridge/
      cp -a /app/packages/server/dist/. /out/server/
      cp -a /app/packages/web/dist/. /out/web/
    '
  t_build_end=$(date +%s%3N)

  podman cp "$APP_DIR/packages/protocol/src/." t3-office-app:/app/packages/protocol/src/
  podman cp "$APP_DIR/packages/t3-bridge/src/." t3-office-app:/app/packages/t3-bridge/src/
  podman cp "$tmp_out/protocol/." t3-office-app:/app/packages/protocol/dist/
  podman cp "$tmp_out/t3-bridge/." t3-office-app:/app/packages/t3-bridge/dist/
  podman cp "$tmp_out/server/." t3-office-app:/app/packages/server/dist/
  podman exec t3-office-app rm -rf /app/packages/web/dist/assets
  podman cp "$tmp_out/web/." t3-office-app:/app/packages/web/dist/

  t_swap_start=$(date +%s%3N)
  podman restart -t 1 t3-office-app >/dev/null
  wait_healthy
  t_swap_end=$(date +%s%3N)
  echo "$new_sha" > .deploy-commit.sha
  echo "[fast-deploy] incremental-full total_ms=$((t_swap_end - t_total_start)) build_ms=$((t_build_end - t_build_start)) swap_downtime_ms=$((t_swap_end - t_swap_start))"
  exit 0
fi

t_build_start=$(date +%s%3N)
podman build --layers=true --target deps -t localhost/t3-office-deps:latest -f Containerfile .
podman build --layers=true -t localhost/t3-office:latest -f Containerfile .
t_build_end=$(date +%s%3N)

t_swap_start=$(date +%s%3N)
podman compose up -d --no-build --force-recreate --no-deps app
wait_healthy
t_swap_end=$(date +%s%3N)

echo "$deps_hash" > .deploy-deps.sha256
echo "$new_sha" > .deploy-commit.sha
echo "[fast-deploy] full-image total_ms=$((t_swap_end - t_total_start)) image_build_ms=$((t_build_end - t_build_start)) swap_downtime_ms=$((t_swap_end - t_swap_start))"
