#!/bin/sh
# Run the WebKit (Safari engine) checks on k3s with an iPhone profile, against THIS checkout's
# site/, served from inside the throwaway pod (as try.sh does). The pod installs the pinned
# `playwright` package for itself and is deleted afterwards; nothing is added to this repo's
# dependencies. Screenshots land in evidence/.
#
#   deploy/k3s/webkit.sh                 the smoke test, then the audio checks
#   deploy/k3s/webkit.sh webkit-audio    only the named suites
set -eu
cd "$(dirname "$0")/../.."
. deploy/k3s/env.sh
NS=wild-math-preview
POD="wild-math-webkit-$(date +%s)"
SUITES="${*:-webkit-smoke webkit-audio}"
VERSION="${WILD_MATH_PLAYWRIGHT_VERSION:-1.55.0}" # must match the browser image tag
kubectl run "$POD" -n "$NS" --restart=Never --image="mcr.microsoft.com/playwright:v$VERSION-noble" --image-pull-policy=Never \
  --overrides="{\"spec\":{\"nodeSelector\":{\"kubernetes.io/hostname\":\"$WILD_MATH_NODE\"}}}" \
  --command -- sleep 1800 >/dev/null
trap 'kubectl delete pod "$POD" -n "$NS" --wait=false >/dev/null 2>&1 || true' EXIT
kubectl wait pod "$POD" -n "$NS" --for=condition=Ready --timeout=120s >/dev/null
kubectl exec "$POD" -n "$NS" -- mkdir -p /tmp/w/shots
COPYFILE_DISABLE=1 tar --no-xattrs -cf - site tests/browser | kubectl exec -i "$POD" -n "$NS" -- tar -C /tmp/w -xf -
kubectl exec "$POD" -n "$NS" -- sh -c 'cd /tmp/w && (nohup node tests/browser/serve.mjs site 8080 >/tmp/w/serve.log 2>&1 &) ; sleep 1'
STATUS=0
kubectl exec "$POD" -n "$NS" -- sh -c 'cd /tmp/w && PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm install --no-save --no-audit --no-fund --ignore-scripts "playwright@$1" >/dev/null 2>&1' _ "$VERSION" || STATUS=$?
for SUITE in $SUITES; do
  echo "## suite: $SUITE"
  kubectl exec "$POD" -n "$NS" -- sh -c 'cd /tmp/w && BASE=http://127.0.0.1:8080 SHOTS=/tmp/w/shots node "tests/browser/$1.mjs"' _ "$SUITE" || { STATUS=$?; echo "## suite $SUITE FAILED (exit $STATUS)"; }
done
mkdir -p evidence
kubectl exec "$POD" -n "$NS" -- tar -C /tmp/w/shots -cf - . | tar -C evidence -xf - || true
exit "$STATUS"
