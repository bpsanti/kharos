#!/usr/bin/env bash
# Rebuilds public/footage/ and public/audio/ from the 1920x1080, 30 fps reference
# render of the launch video (the only copy that survived of the original edit).
#
#   scripts/extract-footage.sh path/to/reference.mp4
#
# Each clip is the visible part of one recorded window, cut on exact frame numbers
# of the reference and cropped to the window, so the designed elements around it
# (labels, badges, captions, frames, shadows) are drawn by the Remotion project.
# Frame ranges skip the frames where the reference blends two scenes; the
# composition holds the first frame of a clip for those frames instead (see `lead`
# in src/timeline.ts).
set -euo pipefail

ref=${1:?usage: scripts/extract-footage.sh path/to/reference.mp4}
here=$(cd "$(dirname "$0")/.." && pwd)
footage="$here/public/footage"
audio="$here/public/audio"
mkdir -p "$footage" "$audio"

# clip NAME FIRST_FRAME END_FRAME CROP [EXTRA_FILTER]
# END_FRAME is exclusive; CROP is w:h:x:y in reference pixels.
clip() {
  local name=$1 first=$2 end=$3 crop=$4 extra=${5:-}
  local filter="trim=start_frame=$first:end_frame=$end,setpts=PTS-STARTPTS"
  if [ -n "$extra" ]; then filter="$filter,$extra"; fi
  filter="$filter,crop=$crop"
  ffmpeg -v error -y -i "$ref" -an -vf "$filter" \
    -c:v libx264 -preset slow -crf 18 -pix_fmt yuv420p -r 30 -movflags +faststart \
    "$footage/$name.mp4"
  echo "$name.mp4"
}

# Paints a flat background over a design element that the reference drew on top of
# a recording: every row of the rectangle repeats the pixels just left of it, which
# restores the flat terminal or page background underneath.
# patch X Y W H  (reference pixels)
patch() {
  echo "split[base][src];[src]crop=2:$4:$(($1 - 4)):$2,scale=$3:$4:flags=neighbor[fill];[base][fill]overlay=$1:$2:format=auto"
}

# Without kharos: the terminal on the left of the split scene (cut by the panel edge).
clip without-terminal 278 511 858:648:24:196

# Without kharos: the claude.ai/code page is a still; the "page recorded after the
# session ended" pill is painted over and redrawn by the composition.
ffmpeg -v error -y -i "$ref" -vf "select=eq(n\,360),format=rgb24,$(patch 1437 184 320 30),crop=733:730:1035:175" \
  -frames:v 1 "$footage/without-session-page.png"
echo without-session-page.png

# With kharos, single terminal: one window, three caption segments.
clip install-terminal 518 724 1246:854:337:50
clip setup-terminal 732 1227 1246:854:337:50
clip once-terminal 1234 1336 1246:854:337:50

# With kharos, "Then just ask": a larger window whose top is cut by the stage. The
# speed badge sits on its top right corner; the area under it is flat background
# (the highlighted prompt row ends near x 1746, the margin after it is plain).
clip ask-terminal 1344 1576 1618:882:151:24 \
  "$(patch 1679 46 68 48),drawbox=x=1746:y=46:w=24:h=48:color=0x181111:t=fill"

# With kharos, split scene: the claude.ai/code page (below the browser frame drawn by
# the composition) and the terminal (cut by the right edge of the frame).
clip launch-session-page 1584 2193 734:730:36:175
clip launch-terminal 1584 2193 1090:794:830:123
clip notify-session-page 2203 2653 734:730:36:175
clip notify-terminal 2193 2653 1090:794:830:123

# Music bed, copied without re-encoding (its fade-in and fade-out are part of it).
ffmpeg -v error -y -i "$ref" -vn -c:a copy "$audio/jellyfish-in-space.m4a"
echo jellyfish-in-space.m4a
