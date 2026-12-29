#!/usr/bin/env bash
# בונה את UltrasIsrael.rbxlx. דורש rojo ו-lune (אפשר לתת נתיב ב-ROJO ו-LUNE).
set -euo pipefail
cd "$(dirname "$0")/.."
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
"${ROJO:-rojo}" build -o "$tmp/base.rbxlx"
"${LUNE:-lune}" run build/build.luau "$tmp/base.rbxlx" UltrasIsrael.rbxlx "$@"
