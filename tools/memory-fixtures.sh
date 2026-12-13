#!/usr/bin/env bash
# File-backed fixtures for tools/qa-memory.mjs. Needs ffmpeg. Writes to $1 (outside the repo).
#   bash tools/memory-fixtures.sh /tmp/imprint-fixtures
set -euo pipefail
OUT=${1:?output folder}
mkdir -p "$OUT"
SRC=public/lab/photos/astronaut.jpg
for s in 4000x3000:12 6000x4000:24 8000x6000:48; do
  ffmpeg -v error -y -i $SRC -vf "scale=${s%:*}:flags=bicubic,noise=alls=12:allf=t" -q:v 3 "$OUT/img${s#*:}mp.jpg"
done
ffmpeg -v error -y -i $SRC -vf scale=6000x4000 "$OUT/img24mp.png"
ffmpeg -v error -y -i $SRC -vf scale=7000x4800 "$OUT/img34mp.png"
A=(-f lavfi -i sine=f=220:sample_rate=44100 -f lavfi -i anoisesrc=a=0.05:r=44100 -filter_complex "[0][1]amix,volume=2,aformat=channel_layouts=stereo")
enc() { ffmpeg -v error -y "${A[@]}" -t "$1" "${@:3}" "$OUT/$2"; }
enc 180 a3min.mp3 -b:a 128k
enc 600 a10min.mp3 -b:a 128k
enc 3600 a60min.mp3 -b:a 128k
enc 600 a10min.wav
enc 600 a10min.flac
enc 3600 a60min.m4a -c:a aac -b:a 64k
enc 3600 a60min-faststart.m4a -c:a aac -b:a 64k -movflags +faststart
enc 3600 a60min.ogg -c:a libopus -b:a 24k
enc 3600 a60min.webm -c:a libopus -b:a 24k
