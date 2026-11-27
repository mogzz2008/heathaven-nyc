#!/usr/bin/env bash
# Normalize every clip to 1280x720, 30 fps CFR, yuv420p, AAC 48 kHz stereo,
# then concat with a full re-encode so the end card holds through the last frame.
set -euo pipefail
cd "$(dirname "$0")/../video"
B=/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf
R=/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf
rm -rf norm
mkdir -p norm
VN="fps=30,scale=1280:720:flags=lanczos,setsar=1,format=yuv420p"
ENC=(-c:v libx264 -preset medium -crf 18 -pix_fmt yuv420p -r 30 -video_track_timescale 15360 -c:a aac -b:a 160k -ar 48000 -ac 2)
dur() { ffprobe -v error -show_entries format=duration -of csv=p=0 "$1"; }

card() { # name secs drawtext-filter
  ffmpeg -y -v error -f lavfi -i "color=c=0x110807:s=1280x720:r=30" -vf "$3" -frames:v 1 "norm/$1.png"
  ffmpeg -y -v error -loop 1 -framerate 30 -i "norm/$1.png" -f lavfi -i "anullsrc=r=48000:cl=stereo" \
    -t "$2" -vf "$VN" -tune stillimage "${ENC[@]}" -shortest "norm/$1.mp4"
}
t() { echo "drawtext=fontfile=$1:text='$2':fontsize=$3:fontcolor=$4:x=(w-text_w)/2:y=$5"; }

card title 3.5 "$(t $B 'HeatHaven NYC' 72 white 250),$(t $R 'Official heat risk. A personal plan. A cool place to go.' 30 0xf3c7a4 360),$(t $R 'Code for Change 2026' 26 0x7ad4ff 440)"

for s in s1 s2 s3 s4 s5 s6; do
  L=$(python3 -c "print(round($(dur $s.mp3)+1.2,3))")
  ffmpeg -y -v error -i $s.webm -i $s.mp3 -filter_complex \
    "[0:v]$VN,tpad=stop_mode=clone:stop_duration=8,trim=duration=$L,setpts=PTS-STARTPTS[v];[1:a]aresample=48000,aformat=channel_layouts=stereo,apad,atrim=duration=$L,asetpts=PTS-STARTPTS[a]" \
    -map "[v]" -map "[a]" "${ENC[@]}" norm/$s.mp4
  echo "normalized $s to $L s"
done

card end 5.5 "$(t $B 'HeatHaven NYC' 68 white 200),$(t $R 'Official heat risk. A personal plan. A cool place to go.' 28 0xf3c7a4 300),$(t $R 'NYC Department of Health Heat Vulnerability Index' 24 0xcbb3a4 380),$(t $R '21 unit tests   |   23 browser checks   |   MIT licensed' 24 0xcbb3a4 430),$(t $R 'Code for Change 2026' 28 0x7ad4ff 510)"

IN=(); F=""; i=0
for c in title s1 s2 s3 s4 s5 s6 end; do
  IN+=(-i "norm/$c.mp4")
  F+="[$i:v][$i:a]"
  i=$((i+1))
done
ffmpeg -y -v error "${IN[@]}" -filter_complex "${F}concat=n=$i:v=1:a=1[v0][a];[v0]$VN[v]" \
  -map "[v]" -map "[a]" "${ENC[@]}" -g 60 -movflags +faststart heathaven-demo.mp4
cp -f heathaven-demo.mp4 ../demo.mp4
echo "total $(dur heathaven-demo.mp4) s"
# Extract the very last frame so we can confirm it is the end card, not black.
ffmpeg -y -v error -sseof -0.05 -i ../demo.mp4 -frames:v 1 -update 1 last-frame.png
echo "wrote last-frame.png"
