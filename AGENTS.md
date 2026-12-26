# Wild Math — repo facts for agents

- Static site in `site/`. Vanilla ES modules, no dependencies, no build step, no framework.
- The owner's private facts (tracker, preview address, cluster node and images) are in `AGENTS.local.md` and `deploy/k3s/local.env`. Git ignores both; read them if they exist. `deploy/k3s/local.env.example` shows what the scripts need.
- Nothing runs on the workstation. Everything goes through k3s:
  - `deploy/k3s/deploy.sh` publishes `site/` to the LAN-only preview and prints its address
  - `deploy/k3s/test.sh` runs the unit tests (`node --test`) in a throwaway pod
  - `deploy/k3s/e2e.sh` runs the Chromium touch, keyboard and reload checks against the preview
  - `deploy/k3s/webkit.sh [suites]` runs the WebKit iPhone-profile checks (smoke test, then audio) against this checkout, served inside a throwaway pod
  - Run the two browser suites one after the other, not at the same time.
  - `deploy/k3s/try.sh [suites]` runs browser suites against this checkout's own `site/`, served inside a throwaway pod, without touching the shared preview. Use it on feature branches and worktrees; `LABS=<id> deploy/k3s/try.sh labs` runs the generic all-labs suite for one lab.
- Adding a lab: read `docs/LAB_CONTRACT.md`. Keep the model free of DOM code so it can be tested in Node.
- The preview is not production. Remove it with `kubectl delete namespace wild-math-preview`.
- Copy on the pages is plain language for curious non-specialists. No analytics, no network calls, no external fonts or scripts. `site/_headers` enforces this with a content security policy, which also blocks inline scripts and style attributes; the test server sends the same headers.
