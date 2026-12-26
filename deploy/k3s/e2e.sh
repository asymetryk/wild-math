#!/bin/sh
# Run the browser checks on k3s against the deployed preview, in a throwaway Chromium pod.
# Screenshots are copied back to evidence/ before the pod is deleted.
#
#   deploy/k3s/e2e.sh                run every suite, one after the other
#   deploy/k3s/e2e.sh pieces music   run the named suites (tests/browser/<name>.mjs)
set -eu
cd "$(dirname "$0")/../.."
. deploy/k3s/env.sh
NS=wild-math-preview
POD="wild-math-e2e-$(date +%s)"
IMAGE="${WILD_MATH_BROWSER_IMAGE:-mcr.microsoft.com/playwright:v1.55.0-noble}"
SUITES="${*:-$(cd tests/browser && ls *.mjs | grep -v -e harness -e webkit | sed 's/\.mjs$//' | tr '\n' ' ')}"
kubectl run "$POD" -n "$NS" --restart=Never --image="$IMAGE" --image-pull-policy=Never \
  --overrides="{\"spec\":{\"nodeSelector\":{\"kubernetes.io/hostname\":\"$WILD_MATH_NODE\"}}}" \
  --command -- sleep 3600 >/dev/null
trap 'kubectl delete pod "$POD" -n "$NS" --wait=false >/dev/null 2>&1 || true' EXIT
kubectl wait pod "$POD" -n "$NS" --for=condition=Ready --timeout=120s >/dev/null
kubectl exec "$POD" -n "$NS" -- mkdir -p /tmp/w/shots
COPYFILE_DISABLE=1 tar --no-xattrs -C tests/browser -cf - . | kubectl exec -i "$POD" -n "$NS" -- tar -C /tmp/w -xf -
STATUS=0
for SUITE in $SUITES; do
  echo "## suite: $SUITE"
  kubectl exec "$POD" -n "$NS" -- sh -c 'cd /tmp/w && LABS="$2" SHOTS=/tmp/w/shots node "$1.mjs"' _ "$SUITE" "${LABS:-}" || { STATUS=$?; echo "## suite $SUITE FAILED (exit $STATUS)"; }
  # Make sure the suite's browser is gone before the next one starts.
  kubectl exec "$POD" -n "$NS" -- sh -c 'pkill -9 -f "[c]hrome-linux" >/dev/null 2>&1; rm -rf /tmp/wm-* >/dev/null 2>&1; true' || true
done
mkdir -p evidence
kubectl exec "$POD" -n "$NS" -- tar -C /tmp/w/shots -cf - . | tar -C evidence -xf - || true
exit "$STATUS"
