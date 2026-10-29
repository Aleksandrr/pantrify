#!/usr/bin/env bash
# deploy.sh — Pantrify deployment script (RULES.md 11.2)
# Usage:
#   ./deploy.sh                 interactive master
#   ./deploy.sh --guide         same as above
#   ./deploy.sh --non-interactive   quiet mode for CI/scripts
# Idempotent: re-running rebuilds the image and replaces the container.

set -euo pipefail

COMPOSE_FILE="$(dirname "$0")/docker-compose.yml"
ENV_FILE="$(dirname "$0")/.env"
VERSION_FILE="$(dirname "$0")/VERSION"

NON_INTERACTIVE=0
if [[ "${1:-}" == "--non-interactive" ]]; then
  NON_INTERACTIVE=1
elif [[ "${1:-}" == "--guide" ]]; then
  NON_INTERACTIVE=0
elif [[ $# -gt 0 ]]; then
  echo "Usage: $0 [--guide | --non-interactive]" >&2
  exit 2
fi

log() { printf '\033[1;32m[deploy]\033[0m %s\n' "$*"; }
die() { printf '\033[1;31m[deploy]\033[0m %s\n' "$*" >&2; exit 1; }

[[ -f "$COMPOSE_FILE" ]] || die "docker-compose.yml not found next to this script"
command -v docker >/dev/null 2>&1 || die "docker is required but not installed"

# Image tag follows the single source of truth (RULES.md 11.1): the VERSION
# file staged next to this script by the release archive. The "+build.N"
# suffix is stripped — '+' is not valid in a docker image tag.
[[ -f "$VERSION_FILE" ]] || die "VERSION file not found next to this script"
VERSION="$(sed 's/+.*//' "$VERSION_FILE")"
export PANTRIFY_VERSION="${VERSION}"
IMAGE="pantrify:${VERSION}"

check_env() {
  if [[ ! -f "$ENV_FILE" ]]; then
    if [[ $NON_INTERACTIVE -eq 1 ]]; then
      die ".env not found. Copy .env.example to .env and set SESSION_SECRET (GROCY_BASE_URL is optional — the login screen will ask)."
    fi
    log "No .env found — creating one from the template."
    cp "$(dirname "$0")/.env.example" "$ENV_FILE"
  fi
  # shellcheck disable=SC1090
  set -a; source "$ENV_FILE"; set +a
  # GROCY_BASE_URL is optional (iteration #53): unset -> the login screen
  # asks for the address too; set without a key -> per-user key login.
  # DEMO_MODE=true (iteration #54) pins the app to the public demo instance
  # and disables the login screen — the Grocy vars are ignored in that mode.
  if [[ "${DEMO_MODE:-}" =~ ^(true|1|on|yes)$ ]]; then
    log "DEMO_MODE is on: the app is pinned to https://demo.grocy.info (no login screen, logins disabled)."
  elif [[ -z "${GROCY_BASE_URL:-}" ]]; then
    log "GROCY_BASE_URL is not set — the login screen will ask for it on first run."
  fi
  if [[ -z "${SESSION_SECRET:-}" || "$SESSION_SECRET" == "change-me-openssl-rand-hex-32" ]]; then
    log "Generating SESSION_SECRET (openssl rand -hex 32)…"
    local secret
    secret="$(openssl rand -hex 32)"
    if grep -q '^SESSION_SECRET=' "$ENV_FILE"; then
      sed -i.bak "s|^SESSION_SECRET=.*|SESSION_SECRET=${secret}|" "$ENV_FILE" && rm -f "$ENV_FILE.bak"
    else
      printf '\nSESSION_SECRET=%s\n' "$secret" >>"$ENV_FILE"
    fi
    set -a; source "$ENV_FILE"; set +a
  fi
}

show_plan() {
  cat <<EOF

  Deployment plan
  ----------------
  Image:      ${IMAGE}
  Port:       ${PANTRIFY_PORT:-3000} -> 3000
  Demo mode:  $([[ "${DEMO_MODE:-}" =~ ^(true|1|on|yes)$ ]] && echo "ON — pinned to https://demo.grocy.info, no login screen" || echo "off")
  Grocy:      ${GROCY_BASE_URL:-(asked on the login screen)}
  API key:    $([[ -n "${GROCY_API_KEY:-}" ]] && echo "set (headless mode — no login screen)" || echo "not set (per-user login on the screen)")
  Steps:      docker compose build -> up -d -> healthcheck -> smoke test

EOF
}

confirm() {
  [[ $NON_INTERACTIVE -eq 1 ]] && return 0
  read -r -p "Continue? [y/N] " answer
  [[ "$answer" == "y" || "$answer" == "Y" ]] || die "Aborted by user."
}

smoke() {
  local base="http://127.0.0.1:${PANTRIFY_PORT:-3000}"
  log "Smoke test: GET / and /api/connection"
  for i in $(seq 1 30); do
    if curl -sf -o /dev/null "$base/"; then break; fi
    [[ $i -eq 30 ]] && die "App did not become reachable at $base/"
    sleep 2
  done
  # /api/connection, not the BFF proxy (iteration #53): with no Grocy
  # connection yet the proxy 503s by design — that is the login screen
  # state, not a broken deployment.
  curl -sf "$base/api/connection" >/dev/null || die "App smoke failed at $base/api/connection"
  log "Smoke OK: app is live (connection endpoint answers)."
}

main() {
  log "Pantrify ${VERSION} deployment"
  check_env
  show_plan
  confirm
  log "Building image (this compiles the app on this machine)…"
  (cd "$(dirname "$0")" && docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE" build)
  log "Starting container…"
  (cd "$(dirname "$0")" && docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE" up -d)
  smoke
  cat <<EOF

  Done. Pantrify is running on port ${PANTRIFY_PORT:-3000}.
  Open http://<this-host>:${PANTRIFY_PORT:-3000} — the login screen asks for the
  Grocy address and the per-user API key (unless GROCY_API_KEY is set in .env,
  or DEMO_MODE=true: then the app opens straight into the pinned demo).

EOF
}

main
