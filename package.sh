#!/bin/bash
# Puts the build output, scripts and web interface into the layout the camera
# reads (/tmp/sd/yi-hack-v5) and packs it.
#
# Usage: ./package.sh [archive name]   (default: yi-hack-v5-updated.tar.gz)
# Needs ./output from the cross-compile step.
set -euo pipefail

ROOT=$(cd "$(dirname "$0")" && pwd)
OUT="$ROOT/output"
ARCHIVE=${1:-yi-hack-v5-updated.tar.gz}
STAGE=$(mktemp -d)
trap 'rm -rf "$STAGE"' EXIT
DEST="$STAGE/yi-hack-v5"
mkdir -p "$DEST"/{bin,sbin,lib,etc/templates}

# Only what the camera runs. -L copies the file behind each symlink: the SD
# card is FAT32, which cannot store symlinks. Any missing file stops the build.
for f in curl dbclient dropbearkey dropbearconvert scp openssl jq mosquitto_pub mosquitto_sub; do
    cp -L "$OUT/bin/$f" "$DEST/bin/$f"
done
cp -L "$OUT/bin/dbclient" "$DEST/bin/ssh"
for f in dropbear pure-ftpd; do
    cp -L "$OUT/sbin/$f" "$DEST/sbin/$f"
done
for f in libssl.so.3 libcrypto.so.3 libmosquitto.so.1 libfuse3.so.3; do
    cp -L "$OUT/lib/$f" "$DEST/lib/$f"
done

cp -R "$ROOT/script" "$DEST/"
cp -R "$ROOT/www" "$DEST/"
cp "$ROOT/version" "$DEST/version"
sh "$ROOT/web/build.sh" "$DEST/www"

# Never pack etc/*.conf itself: extracting would reset the camera's settings.
# check_conf.sh adds missing keys at boot.
cp "$ROOT"/etc/*.conf "$DEST/etc/templates/"

if [ -n "$(find "$DEST" -type l)" ]; then
    echo "ERROR: symlinks cannot be stored on a FAT32 card:" >&2
    find "$DEST" -type l >&2
    exit 1
fi

# Every library a program needs must be in this package or on the camera.
ON_CAMERA=" libc.so.0 ld-uClibc.so.0 libm.so.0 libcrypt.so.0 libutil.so.0 libpthread.so.0 librt.so.0 libdl.so.0 "
BAD=0
for f in "$DEST"/bin/* "$DEST"/sbin/* "$DEST"/lib/*; do
    for lib in $(readelf -d "$f" | sed -n 's/.*(NEEDED).*\[\(.*\)\]/\1/p'); do
        case "$ON_CAMERA" in *" $lib "*) continue;; esac
        [ -f "$DEST/lib/$lib" ] && continue
        echo "ERROR: $(basename "$f") needs $lib, which is not on the camera" >&2
        BAD=1
    done
done
[ "$BAD" -eq 0 ] || exit 1

chmod -R u+rwX,go+rX "$DEST"
chmod 755 "$DEST"/bin/* "$DEST"/sbin/*
tar -czf "$ARCHIVE" --owner=0 --group=0 -C "$STAGE" yi-hack-v5
echo "Packed $ARCHIVE ($(du -h "$ARCHIVE" | cut -f1))"
