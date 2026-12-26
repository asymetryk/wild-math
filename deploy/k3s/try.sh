#!/bin/sh
# Run browser suites against THIS checkout's site/ without touching the shared preview.
# The site is copied into a throwaway Chromium pod on k3s and served from inside that pod,
# so several branches can be tested at the same time. Screenshots land in evidence/.
#
#   deploy/k3s/try.sh labs                 the generic all-labs suite
#   LABS=julia deploy/k3s/try.sh labs      only the named labs
#   deploy/k3s/try.sh labs explore e2e     several suites, one after the other
set -eu
cd "$(dirname "$0")/../.."
. deploy/k3s/env.sh
NS=wild-math-preview
POD="wild-math-try-$(date +%s)-$$"
IMAGE="${WILD_MATH_BROWSER_IMAGE:-mcr.microsoft.com/playwright:v1.55.0-noble}"
SUITES="${*:-labs}"
kubectl run "$POD" -n "$NS" --restart=Never --image="$IMAGE" --image-pull-policy=Never \
  --overrides="{\"spec\":{\"nodeSelector\":{\"kubernetes.io/hostname\":\"$WILD_MATH_NODE\"}}}" \
  --command -- sleep 3600 >/dev/null
trap 'kubectl delete pod "$POD" -n "$NS" --wait=false >/dev/null 2>&1 || true' EXIT
kubectl wait pod "$POD" -n "$NS" --for=condition=Ready --timeout=180s >/dev/null
kubectl exec "$POD" -n "$NS" -- mkdir -p /tmp/w/shots
COPYFILE_DISABLE=1 tar --no-xattrs -cf - site tests/browser | kubectl exec -i "$POD" -n "$NS" -- tar -C /tmp/w -xf -
kubectl exec "$POD" -n "$NS" -- sh -c 'cd /tmp/w && (nohup node tests/browser/serve.mjs site 8080 >/tmp/w/serve.log 2>&1 &) ; sleep 1'
STATUS=0
for SUITE in $SUITES; do
  echo "## suite: $SUITE"
  kubectl exec "$POD" -n "$NS" -- sh -c 'cd /tmp/w/tests/browser && BASE=http://127.0.0.1:8080 LABS="$2" SHOTS=/tmp/w/shots node "$1.mjs"' _ "$SUITE" "${LABS:-}" || { STATUS=$?; echo "## suite $SUITE FAILED (exit $STATUS)"; }
  kubectl exec "$POD" -n "$NS" -- sh -c 'pkill -9 -f "[c]hrome-linux" >/dev/null 2>&1; rm -rf /tmp/wm-* >/dev/null 2>&1; true' || true
done
mkdir -p evidence
kubectl exec "$POD" -n "$NS" -- tar -C /tmp/w/shots -cf - . | tar -C evidence -xf - || true
exit "$STATUS"
