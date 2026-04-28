#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CLI="${ROOT_DIR}/dist/cli.js"

usage() {
  cat <<'USAGE'
Usage:
  scripts/install-macos-launchd.sh --load       Install and start the LaunchAgent
  scripts/install-macos-launchd.sh --unload     Stop the LaunchAgent
  scripts/install-macos-launchd.sh --restart    Restart the LaunchAgent
  scripts/install-macos-launchd.sh --status     Print LaunchAgent status
  scripts/install-macos-launchd.sh              Install the LaunchAgent plist

This compatibility wrapper delegates to:
  node dist/cli.js service <action>

Run npm run build first.
USAGE
}

if [[ ! -f "${CLI}" ]]; then
  echo "Missing ${CLI}. Run npm run build first." >&2
  exit 1
fi

ACTION="install"
case "${1:-}" in
  --help|-h)
    usage
    exit 0
    ;;
  --load)
    ACTION="install-start"
    ;;
  --unload)
    ACTION="stop"
    ;;
  --restart)
    ACTION="restart"
    ;;
  --status)
    ACTION="status"
    ;;
  "")
    ACTION="install"
    ;;
  *)
    usage
    exit 1
    ;;
esac

case "${ACTION}" in
  install)
    node "${CLI}" service install
    ;;
  install-start)
    node "${CLI}" service install
    node "${CLI}" service start
    ;;
  stop|restart|status)
    node "${CLI}" service "${ACTION}"
    ;;
esac
