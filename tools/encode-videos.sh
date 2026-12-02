#!/usr/bin/env bash
# Re-encode the site's videos for the web.
#
#   bash tools/encode-videos.sh <folder-with-original-assets> [only-this-subpath]
#
# e.g. bash tools/encode-videos.sh ../portfolio-site-v5-main/portfolio-site-v5-main/assets
#
# For every source .mp4 it writes, into this site's assets/ folder:
#   name.mp4        capped-bitrate H.264, moov atom first (starts playing before
#                   the download finishes). Audio is copied untouched.
#   name-720.mp4    small variant for phones / slow connections (silent loops only)
#   name.poster.jpg first-second still, shown instantly while the video loads
#
# A re-encode that does not come out smaller than the source is thrown away
# and the source is remuxed instead (same picture, moov atom moved to the front).
set -u
SRC="${1:?usage: encode-videos.sh <source assets folder> [subpath]}"
ONLY="${2:-}"
HERE="$(cd "$(dirname "$0")/.." && pwd)"
DST="$HERE/assets"

size() { stat -c %s "$1" 2>/dev/null || echo 0; }

encode() {  # rel crf maxrate(kbit) small(0|1)
  local rel="$1" crf="$2" maxr="$3" small="$4"
  local in="$SRC/$rel" out="$DST/$rel"
  [ -n "$ONLY" ] && [[ "$rel" != *"$ONLY"* ]] && return
  [ -f "$in" ] || { echo "MISSING $in"; return; }
  mkdir -p "$(dirname "$out")"
  local stem="${out%.mp4}"

  if [ ! -f "$out" ]; then
    ffmpeg -v error -y -i "$in" -map 0:v:0 -map 0:a? \
      -c:v libx264 -preset slow -crf "$crf" -maxrate "${maxr}k" -bufsize "$((maxr * 2))k" \
      -pix_fmt yuv420p -profile:v high -c:a copy -movflags +faststart "$stem.tmp.mp4"
    if [ "$(size "$stem.tmp.mp4")" -lt "$(( $(size "$in") * 90 / 100 ))" ]; then
      mv "$stem.tmp.mp4" "$out"
    else
      rm -f "$stem.tmp.mp4"
      ffmpeg -v error -y -i "$in" -map 0:v:0 -map 0:a? -c copy -movflags +faststart "$out"
    fi
  fi

  if [ "$small" = "1" ] && [ ! -f "$stem-720.mp4" ]; then
    ffmpeg -v error -y -i "$in" -map 0:v:0 -an \
      -vf "scale=-2:'min(720,ih)',fps=30" \
      -c:v libx264 -preset medium -crf 26 -maxrate 2200k -bufsize 4400k \
      -pix_fmt yuv420p -profile:v main -movflags +faststart "$stem-720.mp4"
  fi

  if [ ! -f "$stem.poster.jpg" ]; then
    ffmpeg -v error -y -ss 1 -i "$in" -frames:v 1 -vf "scale='min(1280,iw)':-2" -q:v 4 "$stem.poster.jpg"
  fi

  printf '%-44s %7s MB -> %6s MB' "$rel" "$(( $(size "$in") / 1048576 ))" "$(( $(size "$out") / 1048576 ))"
  [ "$small" = "1" ] && printf '   (720: %s MB)' "$(( $(size "$stem-720.mp4") / 1048576 ))"
  printf '\n'
}

# Silent, looping gallery films on the Visual page (full-bleed stage)
for f in DirectionalFinal KaliFinal SlicedFinal vidB1 vortexYATAY.0 build don ice par pay sea; do
  encode "visual/web/$f.mp4" 24 6000 1
done

# Players with sound
encode "ExtraOrdinary/extraordinary-web.mp4" 23 5000 0
encode "Collapse/col-lapse-promo.mp4"        23 5000 0
encode "Collapse/col-lapse-web.mp4"          24 4000 1
for f in promo2 promo3 promo4 promo6; do
  encode "MOPS/$f.mp4" 24 5000 0
done

# Short clips inside work details
for f in 2 4 6; do
  encode "ACDM/$f.mp4" 24 4000 0
done

echo "done"
