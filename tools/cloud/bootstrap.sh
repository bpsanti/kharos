#!/bin/bash
# Setup script of the cloud environment of this repository (.kharos/environment.json).
# Pasted on claude.ai/code it runs before Claude Code starts; otherwise kharos runs it inside the session.
set -euo pipefail

# The clone: the current folder in a session, a folder under /home/user when pasted.
marker=package-lock.json
repo=${CLAUDE_PROJECT_DIR:-$PWD}
if [ ! -f "$repo/$marker" ]; then
  repo=$(find /home/user -maxdepth 2 -name "$marker" -not -path '*/node_modules/*' -printf '%h\n' -quit 2>/dev/null) || true
fi
# With no clone, nothing was set up: the trap goes, so kharos does not take this for a run of the script.
[ -n "$repo" ] || { echo "no clone found: nothing to set up"; trap - EXIT; exit 0; }
cd "$repo"

# Dependencies from the lockfile, as CI and the README do.
npm ci
