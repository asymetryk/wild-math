#!/bin/sh
# Run the unit tests on the k3s cluster (nothing is built or served on the workstation).
# The source is streamed into a throwaway pod that is deleted when the tests finish.
set -eu
cd "$(dirname "$0")/../.."
. deploy/k3s/env.sh
IMAGE="$WILD_MATH_NODE_IMAGE"
POD="wild-math-test-$(date +%s)"
COPYFILE_DISABLE=1 tar --no-xattrs -czf - package.json site tests | kubectl run "$POD" \
  --namespace wild-math-preview --rm -i --quiet --restart=Never \
  --image="$IMAGE" --image-pull-policy=IfNotPresent \
  --overrides="{\"spec\":{\"nodeSelector\":{\"kubernetes.io/hostname\":\"$WILD_MATH_NODE\"}}}" \
  --command -- sh -c 'mkdir -p /tmp/w && cd /tmp/w && tar -xzf - && node --version && node --test'
