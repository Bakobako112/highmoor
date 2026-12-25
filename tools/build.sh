#!/bin/sh
# MH = makehuman/data from github.com/makehumancommunity/makehuman, X = the data folder of the makehuman-data npm package
cd "$(dirname "$0")/.."
python3 tools/human.py "$MH" "$X/proxies" "$X/skins" "tools/$1.json" "tools/out/$1.glb" && node tools/shrink.mjs "tools/out/$1.glb" "public/models/$1.glb"
