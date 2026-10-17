#!/usr/bin/env bash
# build-release.sh — assemble release archives per RULES.md 11.2/11.3 and compute SHA256.
# Usage: bash scripts/build-release.sh <version>   (e.g. 0.1.0)

set -euo pipefail

VERSION="${1:?version required, e.g. 0.1.0}"
OUT_DIR="download"

# "Application source": code + configs + manifests (with lockfile).
APP_SOURCE=(
  src
  public
  package.json
  bun.lock
  tsconfig.json
  next.config.ts
  postcss.config.mjs
  components.json
  eslint.config.mjs
  vitest.config.ts
  VERSION
  .env.example
)

stage() {
  local target="$1"
  rm -rf "$target"
  mkdir -p "$target"
  for item in "${APP_SOURCE[@]}"; do
    cp -r "$item" "$target/"
  done
}

command -v zip >/dev/null 2>&1 || { echo "zip is required"; exit 1; }

# --- deploy archive (RULES.md 11.2) ---
DEPLOY_DIR="$OUT_DIR/deploy-${VERSION}"
stage "$DEPLOY_DIR"
cp Dockerfile docker-compose.yml deploy.sh README-DEPLOY.md .env.example "$DEPLOY_DIR/"
chmod +x "$DEPLOY_DIR/deploy.sh"
(cd "$OUT_DIR" && zip -qr "deploy-${VERSION}.zip" "deploy-${VERSION}")
rm -rf "$DEPLOY_DIR"

# --- github archive (RULES.md 11.3) ---
GITHUB_DIR="$OUT_DIR/github-${VERSION}"
stage "$GITHUB_DIR"
cp README.md LICENSE .gitignore "$GITHUB_DIR/"
mkdir -p "$GITHUB_DIR/.github/workflows" "$GITHUB_DIR/scripts" "$GITHUB_DIR/tests"
cp .github/workflows/ci.yml "$GITHUB_DIR/.github/workflows/"
cp zap-rules.tsv "$GITHUB_DIR/"
cp scripts/gen-sbom.mjs "$GITHUB_DIR/scripts/"
cp -r tests/* "$GITHUB_DIR/tests/" 2>/dev/null || true
(cd "$OUT_DIR" && zip -qr "github-${VERSION}.zip" "github-${VERSION}")
rm -rf "$GITHUB_DIR"

# --- SHA256 ---
(cd "$OUT_DIR" && sha256sum "deploy-${VERSION}.zip" "github-${VERSION}.zip" > SHA256SUMS.txt)

echo "=== Release ${VERSION} ==="
cat "$OUT_DIR/SHA256SUMS.txt"
