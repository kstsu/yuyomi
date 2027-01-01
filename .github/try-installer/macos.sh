#!/bin/sh
# Installs yuyomi from the disk image, starts it, and checks that it keeps running. Saves a picture of the screen.
set -eu
mkdir -p pictures
volume=$(hdiutil attach -nobrowse installers/*.dmg | awk -F '\t' '/\/Volumes\//{print $NF}')
cp -R "$volume/yuyomi.app" /Applications/
hdiutil detach -quiet "$volume"

codesign --verify --deep --strict /Applications/yuyomi.app
lipo /Applications/yuyomi.app/Contents/MacOS/yuyomi -verify_arch arm64 x86_64
/Applications/yuyomi.app/Contents/MacOS/whisper-cli --help >/dev/null 2>&1

open /Applications/yuyomi.app
sleep 20
screencapture -x pictures/macos.png
pgrep -x yuyomi >/dev/null
echo "yuyomi runs on macOS $(sw_vers -productVersion) $(uname -m)"
