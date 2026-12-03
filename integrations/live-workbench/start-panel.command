#!/bin/bash
# macOS counterpart of start-panel.cmd: double-click in Finder to start the
# PaperOrchestra live workbench (实时论文工作台). Closing this Terminal window
# stops the service.
cd "$(dirname "$0")" || exit 1
# Finder starts .command files without the shell profile, so add the usual Node locations.
export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.local/bin:$PATH"
printf '\033]0;PaperOrchestra 实时工作台\007'

if ! command -v node >/dev/null 2>&1; then
  echo "[错误] 没有找到 Node.js，请先安装 Node.js 22 或更高版本（brew install node）。"
  read -r -p "按回车关闭…" _
  exit 1
fi
if [ ! -f server.mjs ] || [ ! -f public/index.html ]; then
  echo "[错误] 缺少 server.mjs 或 public/index.html，请确认文件夹完整。"
  read -r -p "按回车关闭…" _
  exit 1
fi

# Attach the external PaperOrchestra image if it is not mounted yet.
[ -x "$HOME/.podev/mount-podev.sh" ] && "$HOME/.podev/mount-podev.sh"

# The backend the desktop app uses (its .env holds PO_HOST_AGENT), when it is not the repo copy.
if [ -z "$PAPER_ORCHESTRA_BACKEND_DIR" ] && [ ! -f ../../paper-orchestra/.env ] && [ -f "$HOME/paper-orchestra/.env" ]; then
  export PAPER_ORCHESTRA_BACKEND_DIR="$HOME/paper-orchestra"
fi

STUDIO_APP="${PAPER_ORCHESTRA_STUDIO_APP:-/Applications/PaperOrchestra Studio.app}"
if ! pgrep -qf "PaperOrchestra Studio.app/Contents/MacOS/" && [ -d "$STUDIO_APP" ]; then
  echo "正在启动 PaperOrchestra Studio..."
  open "$STUDIO_APP"
  sleep 3
fi

echo
echo "PaperOrchestra 实时工作台正在启动..."
echo "浏览器会自动打开。关闭此窗口即可停止实时服务。"
echo
node server.mjs --open "$@"
RESULT=$?
if [ "$RESULT" -ne 0 ]; then
  echo
  echo "[错误] 服务已退出，代码 $RESULT"
  read -r -p "按回车关闭…" _
fi
exit $RESULT
