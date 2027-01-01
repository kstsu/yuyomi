#!/bin/sh
# Builds whisper-cli for Apple silicon and Intel into src-tauri/binaries. whisper.cpp publishes no Mac program.
# Needs the Xcode command line tools and CMake. The tag is the version src-tauri/src/engines.rs downloads elsewhere.
set -eu

tag=b5907
commit=5eaee0cc9024eb9e9a99469199920c8b7f5cb9ec
root=$(cd "$(dirname "$0")/.." && pwd)
out="$root/src-tauri/binaries"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

git -c advice.detachedHead=false clone --quiet --depth 1 --branch "$tag" https://github.com/ggml-org/whisper.cpp "$work/src"
test "$(git -C "$work/src" rev-parse HEAD)" = "$commit"

build() { # architecture, name in the Rust target, extra CMake options
  arch=$1 target=$2
  shift 2
  cmake -S "$work/src" -B "$work/$arch" -DCMAKE_BUILD_TYPE=Release -DCMAKE_OSX_DEPLOYMENT_TARGET=13.3 \
    -DCMAKE_OSX_ARCHITECTURES="$arch" -DCMAKE_SYSTEM_NAME=Darwin -DCMAKE_SYSTEM_PROCESSOR="$arch" -DBUILD_SHARED_LIBS=OFF \
    -DGGML_NATIVE=OFF -DGGML_METAL=OFF -DGGML_OPENMP=OFF -DWHISPER_BUILD_TESTS=OFF -DWHISPER_BUILD_SERVER=OFF "$@"
  cmake --build "$work/$arch" --target whisper-cli --parallel
  cp "$work/$arch/bin/whisper-cli" "$out/whisper-cli-$target-apple-darwin"
}

mkdir -p "$out"
build arm64 aarch64 -DGGML_CPU_ARM_ARCH=armv8.2-a+dotprod+fp16
build x86_64 x86_64
lipo -create -output "$out/whisper-cli-universal-apple-darwin" "$out/whisper-cli-aarch64-apple-darwin" "$out/whisper-cli-x86_64-apple-darwin"
lipo -info "$out/whisper-cli-universal-apple-darwin"
