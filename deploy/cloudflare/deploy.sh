#!/bin/sh
# Publish site/ to the Cloudflare Worker `wild-math` on its workers.dev address.
# This uploads static files only; nothing is served or built on the workstation.
# Deploy from main after the unit tests pass (deploy/k3s/test.sh).
set -eu
cd "$(dirname "$0")/../.."
exec wrangler deploy
