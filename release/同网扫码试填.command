#!/bin/zsh
set -eu
cd -- "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null; then
  echo "同网共享需要 Node.js 22.13 或更新版本。单人演示可直接打开旁边的 Hush.html。"
  read -r "answer?按回车退出。"
  exit 1
fi
exec node Hush-room.mjs --lan --open
