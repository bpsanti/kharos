#!/bin/bash
# Setup script of the cloud environment of this repository (.kharos/environment.json).
# Pasted on claude.ai/code it runs before Claude Code starts; otherwise kharos runs it inside the session.
# It installs the dependencies, and no-mistakes with the provider plugin it needs there (see CONTRIBUTING.md).
set -euo pipefail

no_mistakes=v1.111.0
# SHA-256 of tools/cloud/nm-gh-rest: a new plugin changes this script too, so a cached environment runs it again.
# 721431970e48fd75598b4493ad23e577c74918af4da9bab50e520c3f8f1ffb8d

# Only a cloud machine is set up. In a session, Claude Code says it is one. Pasted, the script runs before that, as
# root, from outside any clone; run from a checkout on a person's machine, it stops here.
plugin=tools/cloud/nm-gh-rest
if [ "${CLAUDE_CODE_REMOTE:-}" = true ]; then
  repo=${CLAUDE_PROJECT_DIR:-$PWD}
elif [ "$(id -u)" = 0 ] && [ ! -f "$(dirname "$0")/nm-gh-rest" ]; then
  repo=
else
  echo "not a Claude Code cloud session: nothing was changed" >&2
  exit 1
fi
if [ ! -f "$repo/$plugin" ]; then
  repo=
  for dir in /home/user/*; do
    if [ -f "$dir/$plugin" ]; then repo=$dir; fi
  done
fi
# With no clone, nothing was set up: the trap goes, so kharos does not take this for a run of the script.
[ -n "$repo" ] || { echo "no clone of kharos found: nothing to set up"; trap - EXIT; exit 0; }
cd "$repo"

# Dependencies from the lockfile, as CI and CONTRIBUTING.md do.
npm ci

# Through the Go module proxy: the GitHub proxy of a session serves only its own repository, so the installer and
# the releases of no-mistakes are out of reach.
if [[ "$(/usr/local/bin/no-mistakes --version 2>/dev/null || true)" != "no-mistakes version $no_mistakes "* ]]; then
  PATH=$PATH:/usr/local/go/bin GOBIN=/usr/local/bin go install "github.com/kunchenguid/no-mistakes/cmd/no-mistakes@$no_mistakes"
fi

# A copy outside the clone, so it stays the same whatever branch the session checks out.
install -m 0755 "$plugin" /usr/local/bin/nm-gh-rest
config=${HOME:-/root}/.no-mistakes/config.yaml
if [ ! -e "$config" ]; then
  mkdir -p "$(dirname "$config")"
  cat > "$config" <<'YAML'
# Written by tools/cloud/bootstrap.sh of kharos, for this cloud machine only.
provider_plugins:
  gh-rest:
    command: /usr/local/bin/nm-gh-rest
    hosts: ["github.com"]
YAML
fi
