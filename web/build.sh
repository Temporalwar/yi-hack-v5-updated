#!/bin/sh
# Builds the web interface: joins the scripts, stamps the version and
# compresses everything. The camera's httpd serves the .gz files, and prefers
# them over plain ones, so only .gz files are written.
#
# Usage: web/build.sh [output directory]   (default: www)
# jquery.min.js and the icons come from the upstream base install.
set -e

ROOT=$(cd "$(dirname "$0")/.." && pwd)
SRC="$ROOT/web"
OUT=${1:-$ROOT/www}
VERSION=$(tr -d '[:space:]' < "$ROOT/version")
[ -n "$VERSION" ] || { echo "ERROR: the version file is empty" >&2; exit 1; }

# $1 = output path, rest = input files
pack()
{
    DEST="$OUT/$1.gz"
    shift
    mkdir -p "$(dirname "$DEST")"
    cat "$@" | sed "s/@VERSION@/$VERSION/g" | gzip -9 -n > "$DEST"
}

pack index.html "$SRC/index.html"
pack css/app.css "$SRC/css/app.css"
pack js/app.js "$SRC/js/core.js" "$SRC"/js/modules/*.js
for PAGE in "$SRC"/pages/*.html; do
    pack "pages/$(basename "$PAGE")" "$PAGE"
done

echo "Web interface $VERSION built in $OUT"
