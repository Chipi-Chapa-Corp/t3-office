#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."
APP_DIR="$PWD"
UNIT_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user"
UNIT="t3-office-deploy"

if [[ "${1:-}" == "--uninstall" ]]; then
  systemctl --user disable --now "$UNIT.timer"
  rm -f "$UNIT_DIR/$UNIT.timer" "$UNIT_DIR/$UNIT.service"
  systemctl --user daemon-reload
  echo "Auto-deploy removed. The office keeps running."
  exit 0
fi

fail() { echo "Cannot install: $*" >&2; exit 1; }

for tool in podman git curl flock systemctl; do
  command -v "$tool" >/dev/null || fail "$tool is missing"
done
podman compose version >/dev/null 2>&1 || fail "'podman compose' does not work for $USER"
podman container exists t3-office-app || fail "container t3-office-app does not exist for $USER; run ./scripts/fast-deploy.sh --full first"
[[ -f .env ]] || fail "$APP_DIR/.env is missing"
[[ "$(git branch --show-current)" == main ]] || fail "$APP_DIR is not on branch main"
git diff --quiet HEAD || fail "$APP_DIR has uncommitted changes, see 'git status'"
[[ -f .deploy-commit.sha ]] || fail "$APP_DIR/.deploy-commit.sha is missing; run ./scripts/fast-deploy.sh first"
[[ "$(loginctl show-user "$USER" -p Linger --value)" == yes ]] || loginctl enable-linger "$USER" ||
  fail "run 'sudo loginctl enable-linger $USER' and repeat"

mkdir -p "$UNIT_DIR"
cat >"$UNIT_DIR/$UNIT.service" <<UNIT_FILE
[Unit]
Description=Deploy T3 Office commits that passed CI

[Service]
Type=oneshot
WorkingDirectory=$APP_DIR
ExecStart=$APP_DIR/scripts/auto-deploy.sh
Environment="PATH=$PATH"
KillMode=process
TimeoutStartSec=1h
UNIT_FILE
cat >"$UNIT_DIR/$UNIT.timer" <<UNIT_FILE
[Unit]
Description=Check for new T3 Office commits every minute

[Timer]
OnActiveSec=1min
OnUnitInactiveSec=1min
AccuracySec=5s

[Install]
WantedBy=timers.target
UNIT_FILE
systemctl --user daemon-reload

echo "Running the first check..."
systemctl --user start "$UNIT.service" || {
  journalctl --user -u "$UNIT" -n 30 --no-pager
  fail "the first check failed, the timer is not enabled"
}
systemctl --user enable --now "$UNIT.timer"
echo "Auto-deploy is on. Log: journalctl --user -u $UNIT -f"
echo "Turn off: ./scripts/install-auto-deploy.sh --uninstall"
