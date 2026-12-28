#!/bin/sh
# Turns the pictures that Blender made into small ones for the browser: art/cards/pack.sh <folder with png>
to="$(dirname "$0")/../../games/war/client/pictures"; mkdir -p "$to"
for f in "$1"/*.png; do cwebp -quiet -q 80 -m 6 -sharp_yuv "$f" -o "$to/$(basename "$f" .png).webp"; done
