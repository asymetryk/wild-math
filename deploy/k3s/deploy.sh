#!/bin/sh
# Publish the current site/ folder to the k3s LAN preview.
# Remove everything again with: kubectl delete namespace wild-math-preview
set -eu
cd "$(dirname "$0")/../.."
. deploy/k3s/env.sh
BUNDLE="$(mktemp -d)/site.tgz"
COPYFILE_DISABLE=1 tar --no-xattrs -czf "$BUNDLE" site
# preview.yaml carries no cluster details: the node, image and host name are filled in here.
sed -e "s|__NODE__|$WILD_MATH_NODE|" -e "s|__WEB_IMAGE__|$WILD_MATH_WEB_IMAGE|" -e "s|__PREVIEW_HOST__|$WILD_MATH_PREVIEW_HOST|" \
  deploy/k3s/preview.yaml | kubectl apply -f -
kubectl -n wild-math-preview create configmap wild-math-site \
  --from-file=site.tgz="$BUNDLE" --dry-run=client -o yaml | kubectl apply --server-side --force-conflicts -f -
# The pod unpacks the archive when it starts, so restart it to pick up new files.
kubectl -n wild-math-preview rollout restart deployment/wild-math-preview
kubectl -n wild-math-preview rollout status deployment/wild-math-preview --timeout=120s
rm -f "$BUNDLE"
echo "Preview: http://$WILD_MATH_PREVIEW_HOST/"
