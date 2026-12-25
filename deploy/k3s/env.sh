# Sourced by the scripts in this folder. The cluster's own details (node name, image names,
# preview host name) are not kept in the repository: they come from deploy/k3s/local.env,
# which git ignores. Copy local.env.example to local.env and fill it in. A linked worktree
# falls back to the main checkout's copy.
for WILD_MATH_ENV in deploy/k3s/local.env "$(git rev-parse --git-common-dir 2>/dev/null)/../deploy/k3s/local.env"; do
  if [ -f "$WILD_MATH_ENV" ]; then . "$WILD_MATH_ENV"; break; fi
done
: "${WILD_MATH_NODE:?Set WILD_MATH_NODE in deploy/k3s/local.env (see deploy/k3s/local.env.example)}"
: "${WILD_MATH_NODE_IMAGE:?Set WILD_MATH_NODE_IMAGE in deploy/k3s/local.env (see deploy/k3s/local.env.example)}"
: "${WILD_MATH_WEB_IMAGE:?Set WILD_MATH_WEB_IMAGE in deploy/k3s/local.env (see deploy/k3s/local.env.example)}"
: "${WILD_MATH_PREVIEW_HOST:?Set WILD_MATH_PREVIEW_HOST in deploy/k3s/local.env (see deploy/k3s/local.env.example)}"
