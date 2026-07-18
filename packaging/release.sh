#!/usr/bin/env bash
# Publish the current package.json version to Homebrew (gndps/homebrew-tap).
# Pushes the tag, hashes the GitHub source tarball, renders the formula, and
# pushes it to the tap over SSH. No CI or secrets needed — SSH access to gndps
# is all that's required.
set -euo pipefail
cd "$(dirname "$0")/.."

REPO="gndps/peonping-ui"
TAP_SSH="git@github.com:gndps/homebrew-tap.git"
VERSION="$(node -p "require('./package.json').version")"
TAG="v${VERSION}"
URL="https://github.com/${REPO}/archive/refs/tags/${TAG}.tar.gz"

echo "==> Releasing ${TAG}"
git rev-parse "$TAG" >/dev/null 2>&1 || { echo "tag $TAG not found — run 'just bump' first"; exit 1; }
git push origin "$TAG" 2>/dev/null || true

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

echo "==> Hashing source tarball"
for i in $(seq 1 12); do
  curl -sfL "$URL" -o "$TMP/src.tgz" && break
  echo "   waiting for GitHub to publish the tag archive..."; sleep 3
done
SHA="$(shasum -a 256 "$TMP/src.tgz" | awk '{print $1}')"
echo "   sha256=$SHA"

echo "==> Updating tap formula"
git clone -q "$TAP_SSH" "$TMP/tap"
mkdir -p "$TMP/tap/Formula"
sed -e "s#__URL__#${URL}#" -e "s#__SHA__#${SHA}#" packaging/peonping-ui.rb.tmpl > "$TMP/tap/Formula/peonping-ui.rb"
git -C "$TMP/tap" add Formula/peonping-ui.rb
if git -C "$TMP/tap" commit -q -m "peonping-ui ${VERSION}"; then
  git -C "$TMP/tap" push
  echo "==> Done. Update with:  brew upgrade gndps/tap/peonping-ui"
else
  echo "==> No formula changes."
fi
