#!/bin/sh
# Converts a voice memo (iPhone .m4a, video .mov/.mp4, .mp3…) into the WAV the bench reads.
# Needs ffmpeg on YOUR computer (brew install ffmpeg / apt install ffmpeg). Nothing is sent anywhere.
#   sh tests/outils/convertir.sh ~/Downloads/memo.m4a reel-02-frere-jacques
# writes tests/audio/reel-02-frere-jacques.wav
set -e
[ $# -eq 2 ] || { echo "Usage : sh tests/outils/convertir.sh FICHIER_SOURCE NOM_DE_LA_FICHE"; exit 1; }
dossier="$(dirname "$0")/../audio"
mkdir -p "$dossier"
ffmpeg -loglevel error -y -i "$1" -vn -ac 1 -ar 44100 -c:a pcm_s16le "$dossier/$2.wav"
echo "Écrit : tests/audio/$2.wav"
