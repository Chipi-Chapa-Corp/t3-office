#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."
APP_DIR="$PWD"
UNIT_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user"
UNIT="t3-office-deploy"

if [[ "${1:-}" == "--uninstall" ]]; then
  systemctl --user disable --now "$UNIT.service"
  rm -f "$UNIT_DIR/$UNIT.service"
  systemctl --user daemon-reload
  echo "Auto-deploy removed. The office keeps running."
  exit 0
fi

fail() { echo "Cannot install: $*" >&2; exit 1; }

for tool in podman git curl flock systemctl; do
  command -v "$tool" >/dev/null || fail "$tool is missing"
done
podman compose version >/dev/null 2>&1 || fail "'podman compose' does not work for $USER"
[[ -f .env ]] || fail "$APP_DIR/.env is missing"
[[ "$(git branch --show-current)" == main ]] || fail "$APP_DIR is not on branch main"
git diff --quiet HEAD || fail "$APP_DIR has uncommitted changes, see 'git status'"
[[ "$(loginctl show-user "$USER" -p Linger --value)" == yes ]] || loginctl enable-linger "$USER" ||
  fail "run 'sudo loginctl enable-linger $USER' and repeat"

mkdir -p "$UNIT_DIR"
cat >"$UNIT_DIR/$UNIT.service" <<UNIT_FILE
[Unit]
Description=Deploy T3 Office commits that passed CI

[Service]
WorkingDirectory=$APP_DIR
ExecStart=/usr/bin/env bash -c 'while :; do ./scripts/auto-deploy.sh && sleep 2 || sleep 20; done'
Environment="PATH=$PATH"
KillMode=process
Restart=always

[Install]
WantedBy=default.target
UNIT_FILE
systemctl --user daemon-reload

echo "Deploying the newest verified main. The first run builds the container and takes a few minutes..."
./scripts/auto-deploy.sh
[[ ! -e .deploy-failed ]] || fail "the newest main was rejected, see the log above; the previous version is running"
systemctl --user enable --now "$UNIT.service"
echo "Auto-deploy is on. Log: journalctl --user -u $UNIT -f"
echo "Turn off: ./scripts/install-auto-deploy.sh --uninstall"
