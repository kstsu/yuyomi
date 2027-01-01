#!/bin/sh
# Installs the .deb, starts it and the AppImage on a virtual screen, and checks that the windows open. Saves pictures.
set -eu
mkdir -p pictures
sudo apt-get update -qq
sudo apt-get install -y -qq ./installers/*.deb xvfb xdotool imagemagick dbus-x11 openbox >/dev/null
chmod +x installers/*.AppImage

try() { # name, command
  name=$1
  shift
  HOME=$(mktemp -d) xvfb-run -a -s '-screen 0 1280x900x24' dbus-run-session -- sh -c '
    picture=$1; shift
    openbox & "$@" & app=$!
    sleep 20
    import -window root "$picture"
    xdotool search --onlyvisible --name "^yuyomi$" >/dev/null && kill -0 "$app"
    result=$?
    kill "$app"
    exit "$result"' sh "pictures/linux-$name.png" "$@"
  echo "yuyomi ($name) runs on $(. /etc/os-release && echo "$PRETTY_NAME")"
}

try deb yuyomi
try appimage ./installers/*.AppImage --appimage-extract-and-run
