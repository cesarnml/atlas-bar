#!/bin/sh
# Runs sidebar.swift, compiled once for each version of it. `--build` only compiles.
# Exits 4 when it can't be compiled, which takes Apple's command line tools.
src="$(dirname "$0")/sidebar.swift"
dir="$HOME/Library/Caches/usage-bar"
bin="$dir/sidebar-$(/usr/bin/shasum "$src" | cut -c1-12)"
if [ ! -x "$bin" ]; then
  /usr/bin/xcode-select -p >/dev/null 2>&1 || exit 4
  mkdir -p "$dir"
  /usr/bin/xcrun swiftc -O "$src" -o "$bin.$$" || exit 4
  mv "$bin.$$" "$bin"  # whole or not at all: another session may be doing the same
fi
[ "$1" = --build ] || exec "$bin"
