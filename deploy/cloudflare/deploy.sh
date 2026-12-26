#!/bin/sh
# Publish site/ to the Cloudflare Worker `wild-math` on its workers.dev address.
# This uploads static files only; nothing is served or built on the workstation.
# Deploy from main after the unit tests pass (deploy/k3s/test.sh).
set -eu
cd "$(dirname "$0")/../.."
if [ "$(git rev-parse --abbrev-ref HEAD)" != main ] || [ -n "$(git status --porcelain)" ]; then
  echo "Not deployed: switch to main and commit or remove local changes first." >&2
  exit 1
fi
exec wrangler deploy
