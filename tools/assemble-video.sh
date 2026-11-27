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
# Regular GOPs (1s keyframes). Do not use -tune stillimage: some players drop
# the tail of a still-tuned stream and show black for the last 1–2 seconds.
ENC=(-c:v libx264 -preset medium -crf 18 -pix_fmt yuv420p -r 30 -g 30 -keyint_min 30 -sc_threshold 0 -x264-params "keyint=30:min-keyint=30:scenecut=0:open-gop=0" -c:a aac -b:a 160k -ar 48000 -ac 2)
dur() { ffprobe -v error -show_entries format=duration -of csv=p=0 "$1"; }
vframes() { ffprobe -v error -select_streams v:0 -count_frames -show_entries stream=nb_read_frames -of csv=p=0 "$1"; }

# Still card -> real 30 fps CFR clip with silent stereo audio of the SAME duration.
# Video is encoded first for an exact frame count, then audio is padded to match.
card() { # name seconds drawtext-filter
  local name="$1" secs="$2" vf="$3"
  local frames
  frames=$(python3 -c "print(int(round($secs * 30)))")
  local exact
  exact=$(python3 -c "print(round($frames / 30, 6))")
  ffmpeg -y -v error -f lavfi -i "color=c=0x110807:s=1280x720:r=30:d=$exact" -vf "$vf,$VN" -frames:v "$frames" -c:v libx264 -preset medium -crf 18 -pix_fmt yuv420p -r 30 -g 30 -keyint_min 30 -sc_threshold 0 -an "norm/${name}_v.mp4"
  ffmpeg -y -v error -i "norm/${name}_v.mp4" -f lavfi -i "anullsrc=r=48000:cl=stereo" \
    -filter_complex "[0:v]setpts=PTS-STARTPTS[v];[1:a]atrim=duration=$exact,asetpts=PTS-STARTPTS[a]" \
    -map "[v]" -map "[a]" "${ENC[@]}" -shortest "norm/${name}.mp4"
  echo "card $name ${frames} frames (${exact}s)"
}
t() { echo "drawtext=fontfile=$1:text='$2':fontsize=$3:fontcolor=$4:x=(w-text_w)/2:y=$5"; }

card title 3.5 "$(t $B 'HeatHaven NYC' 72 white 250),$(t $R 'Official heat risk. A personal plan. A cool place to go.' 30 0xf3c7a4 360),$(t $R 'Code for Change 2026' 26 0x7ad4ff 440)"

for s in s1 s2 s3 s4 s5 s6; do
  L=$(python3 -c "print(round($(dur $s.mp3)+1.2,3))")
  frames=$(python3 -c "print(int(round($L * 30)))")
  exact=$(python3 -c "print(round($frames / 30, 6))")
  # tpad clones the last frame if the capture is short; then trim to an exact
  # frame count so audio and video durations match to the millisecond.
  ffmpeg -y -v error -i $s.webm -i $s.mp3 -filter_complex \
    "[0:v]$VN,tpad=stop_mode=clone:stop_duration=8,trim=end_frame=$frames,setpts=PTS-STARTPTS[v];[1:a]aresample=48000,aformat=channel_layouts=stereo,apad,atrim=duration=$exact,asetpts=PTS-STARTPTS[a]" \
    -map "[v]" -map "[a]" "${ENC[@]}" -shortest "norm/$s.mp4"
  echo "normalized $s to $exact s ($frames frames)"
done

# Hold the end card a full 6 seconds (regular GOPs, no stillimage tune).
card end 6.0 "$(t $B 'HeatHaven NYC' 68 white 200),$(t $R 'Official heat risk. A personal plan. A cool place to go.' 28 0xf3c7a4 300),$(t $R 'NYC Department of Health Heat Vulnerability Index' 24 0xcbb3a4 380),$(t $R '21 unit tests   |   23 browser checks   |   MIT licensed' 24 0xcbb3a4 430),$(t $R 'Code for Change 2026' 28 0x7ad4ff 510)"

IN=(); F=""; i=0
for c in title s1 s2 s3 s4 s5 s6 end; do
  IN+=(-i "norm/$c.mp4")
  F+="[$i:v][$i:a]"
  i=$((i+1))
done
ffmpeg -y -v error "${IN[@]}" -filter_complex "${F}concat=n=$i:v=1:a=1[v0][a0];[v0]$VN,tpad=stop_mode=clone:stop_duration=0.25,setpts=PTS-STARTPTS[v];[a0]aresample=48000,aformat=channel_layouts=stereo,asetpts=PTS-STARTPTS[a]" \
  -map "[v]" -map "[a]" "${ENC[@]}" -g 30 -movflags +faststart -shortest heathaven-demo.mp4

# Finishing pass: force video duration >= audio, lock to exact frame count,
# and make the last frame a keyframe so the end card cannot drop out.
VD=$(ffprobe -v error -select_streams v:0 -show_entries stream=duration -of csv=p=0 heathaven-demo.mp4)
AD=$(ffprobe -v error -select_streams a:0 -show_entries stream=duration -of csv=p=0 heathaven-demo.mp4)
echo "pre-finish video=$VD audio=$AD"
python3 - << PY
import subprocess, math
vd=float("$VD"); ad=float("$AD")
# Use the longer of the two, snapped up to a whole frame, plus a 3-frame pad
# so the end card is still on screen at the exact last millisecond.
end = max(vd, ad)
frames = int(math.ceil(end * 30)) + 3
exact = frames / 30
open('/tmp/cfc-finish.env','w').write(f'FRAMES={frames}\nEXACT={exact:.6f}\n')
print(f'finish frames={frames} exact={exact:.6f}s')
PY
# shellcheck disable=SC1091
source /tmp/cfc-finish.env
ffmpeg -y -v error -i heathaven-demo.mp4 -filter_complex \
  "[0:v]$VN,tpad=stop_mode=clone:stop_duration=1,trim=end_frame=$FRAMES,setpts=PTS-STARTPTS[v];[0:a]aresample=48000,aformat=channel_layouts=stereo,apad,atrim=duration=$EXACT,asetpts=PTS-STARTPTS[a]" \
  -map "[v]" -map "[a]" "${ENC[@]}" -g 30 -force_key_frames "expr:eq(n,$FRAMES-1)" -movflags +faststart -shortest ../demo.mp4
cp -f ../demo.mp4 heathaven-demo.mp4

echo "total $(dur ../demo.mp4) s"
ffprobe -v error -show_entries stream=codec_type,codec_name,width,height,pix_fmt,r_frame_rate,sample_rate,duration,nb_frames -show_entries format=duration -of default ../demo.mp4

# Verify the end card at 1:40, 1:41, and the true last frame (decode, then seek).
mkdir -p frames
VD=$(ffprobe -v error -select_streams v:0 -show_entries stream=duration -of csv=p=0 ../demo.mp4)
AD=$(ffprobe -v error -select_streams a:0 -show_entries stream=duration -of csv=p=0 ../demo.mp4)
FRAMES_OUT=$(ffprobe -v error -select_streams v:0 -count_frames -show_entries stream=nb_read_frames -of csv=p=0 ../demo.mp4)
LAST=$((FRAMES_OUT-1))
ffmpeg -y -v error -i ../demo.mp4 -ss 100 -frames:v 1 -update 1 frames/check-1m40.png
ffmpeg -y -v error -i ../demo.mp4 -ss 101 -frames:v 1 -update 1 frames/check-1m41.png
ffmpeg -y -v error -i ../demo.mp4 -vf "select='eq(n,$LAST)'" -vsync vfr -frames:v 1 -update 1 frames/check-last.png
ffmpeg -y -v error -sseof -0.01 -i ../demo.mp4 -frames:v 1 -update 1 last-frame.png
echo "video=$VD audio=$AD frames=$FRAMES_OUT last_n=$LAST"
python3 - << 'PY'
from pathlib import Path
from PIL import Image
for name in ['frames/check-1m40.png','frames/check-1m41.png','frames/check-last.png','last-frame.png']:
    im=Image.open(name).convert('RGB')
    px=list(im.getdata())
    n=len(px)
    avg=tuple(round(sum(c[i] for c in px)/n,1) for i in range(3))
    # End-card title lives near the center; a true black tail would be ~0 here.
    crop=im.crop((300,180,980,400))
    cpx=list(crop.getdata())
    cavg=tuple(round(sum(c[i] for c in cpx)/len(cpx),1) for i in range(3))
    black=100*sum(1 for c in px if c[0]<8 and c[1]<8 and c[2]<8)/n
    print(f'{name}: avg={avg} center={cavg} near-black={black:.2f}%')
    if cavg[0] < 8 and cavg[1] < 8 and cavg[2] < 8:
        raise SystemExit(f'FAIL {name} looks black at the title region')
print('end-card frames look good')
PY
