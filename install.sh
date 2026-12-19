#!/usr/bin/env bash
# AI 剪輯工具包安裝腳本（macOS）
# 會檢查並補齊：Node.js、FFmpeg、Git、Whisper、HyperFrames、Remotion 起手專案、剪輯 skill，
# 最後可選擇設定 ElevenLabs 配音金鑰。
# 已經有的不會重裝，可以重複執行。
#
# 用法：
#   ./install.sh              一步一步問，同意才裝
#   ./install.sh --yes        全部同意，不再詢問（Remotion 授權也視為已讀；ElevenLabs 金鑰那一步還是會問你）
#   ./install.sh --check      只檢查，不安裝任何東西
#   ./install.sh --no-remotion            不裝 Remotion 起手專案
#   ./install.sh --project-dir <資料夾>   Remotion 起手專案放哪（預設 ~/Developer/video-kit）
#
# 測試用：KIT_HOME=<資料夾> 會把 skill 和專案寫到該資料夾，並且不安裝任何系統軟體。

set -u

HF_VERSION="0.10.49"        # HyperFrames CLI 版本（已測）
WHISPER_MODEL="small"       # 中文要用多語模型，不能用 small.en
NODE_MIN=22

MODE="ask"                  # ask | yes | check
WITH_REMOTION=1
REPO_DIR="$(cd "$(dirname "$0")" && pwd)"
TARGET_HOME="${KIT_HOME:-$HOME}"
TEST_MODE=0
[ -n "${KIT_HOME:-}" ] && TEST_MODE=1
PROJECT_DIR=""

while [ $# -gt 0 ]; do
  case "$1" in
    --yes|-y) MODE="yes" ;;
    --check) MODE="check" ;;
    --no-remotion) WITH_REMOTION=0 ;;
    --project-dir)
      shift
      [ $# -gt 0 ] || { echo "--project-dir 後面要接資料夾"; exit 2; }
      PROJECT_DIR="$1" ;;
    -h|--help) sed -n '2,15p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "不認得的參數：$1（用 --help 看用法）"; exit 2 ;;
  esac
  shift
done
[ -n "$PROJECT_DIR" ] || PROJECT_DIR="$TARGET_HOME/Developer/video-kit"

PASS=0; FAIL=0; SKIP=0
RESULTS=""
add_result() { RESULTS="${RESULTS}$1
"; }
ok()   { PASS=$((PASS+1)); add_result "  [通過] $1"; echo "  ✓ $1"; }
bad()  { FAIL=$((FAIL+1)); add_result "  [失敗] $1"; echo "  ✗ $1"; }
skip() { SKIP=$((SKIP+1)); add_result "  [略過] $1"; echo "  - $1"; }
step() { echo; echo "== $1"; }

# 問使用者要不要做某件事。--yes 一律同意；--check 一律不做。
confirm() {
  [ "$MODE" = "yes" ] && return 0
  [ "$MODE" = "check" ] && return 1
  if [ ! -t 0 ]; then
    echo "  （不是互動式終端機，沒辦法詢問；要自動安裝請加 --yes）"
    return 1
  fi
  printf "  %s [y/N] " "$1"
  read -r ans
  case "$ans" in y|Y|yes|YES) return 0 ;; *) return 1 ;; esac
}

can_install_system() {
  [ "$MODE" != "check" ] && [ "$TEST_MODE" -eq 0 ]
}

if [ "$(uname -s)" != "Darwin" ]; then
  echo "這支腳本給 macOS 用。Windows 請用 install.ps1。"
  exit 1
fi

echo "AI 剪輯工具包安裝（macOS）"
[ "$MODE" = "check" ] && echo "模式：只檢查，不安裝"
[ "$TEST_MODE" -eq 1 ] && echo "測試模式：寫入 $TARGET_HOME，不安裝系統軟體"

# ---------- Homebrew ----------
load_brew() {
  if command -v brew >/dev/null 2>&1; then return 0; fi
  for b in /opt/homebrew/bin/brew /usr/local/bin/brew; do
    if [ -x "$b" ]; then eval "$("$b" shellenv)"; return 0; fi
  done
  return 1
}

step "Homebrew（用來裝 Node.js、FFmpeg、Whisper）"
if load_brew; then
  ok "Homebrew 已安裝"
else
  if can_install_system && confirm "沒有 Homebrew。要用官方安裝程式裝嗎？（免費；過程會要你輸入這台電腦的密碼）"; then
    /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
    if load_brew; then ok "Homebrew 安裝完成"; else bad "Homebrew 安裝失敗，請照 https://brew.sh 手動安裝後再跑一次"; fi
  else
    bad "沒有 Homebrew（到 https://brew.sh 安裝後再跑一次）"
  fi
fi

# 用 brew 裝一個套件：brew_install <顯示名稱> <formula> <說明>
brew_install() {
  if ! command -v brew >/dev/null 2>&1; then
    bad "$1 沒裝，而且沒有 Homebrew 可以裝"
    return 1
  fi
  if can_install_system && confirm "要安裝 $1 嗎？（$3）"; then
    if brew install "$2"; then return 0; fi
    bad "$1 安裝失敗（brew install $2）"
    return 1
  fi
  bad "$1 沒裝（手動安裝：brew install $2）"
  return 1
}

# ---------- Node.js ----------
node_major() { node -v 2>/dev/null | sed 's/^v//' | cut -d. -f1; }

step "Node.js（要 ${NODE_MIN} 以上）"
NM="$(node_major)"
if [ -n "$NM" ] && [ "$NM" -ge "$NODE_MIN" ] 2>/dev/null; then
  ok "Node.js $(node -v)"
else
  [ -n "$NM" ] && echo "  目前是 $(node -v)，太舊"
  if brew_install "Node.js" node "免費，約 100 MB"; then
    hash -r
    NM="$(node_major)"
    if [ -n "$NM" ] && [ "$NM" -ge "$NODE_MIN" ] 2>/dev/null; then
      ok "Node.js $(node -v)"
    else
      bad "Node.js 裝了但版本還是不對：$(node -v 2>/dev/null)。可能有舊版排在 PATH 前面"
    fi
  fi
fi
HAVE_NODE=0
NM="$(node_major)"
[ -n "$NM" ] && [ "$NM" -ge "$NODE_MIN" ] 2>/dev/null && HAVE_NODE=1

# ---------- FFmpeg ----------
step "FFmpeg"
if command -v ffmpeg >/dev/null 2>&1 && command -v ffprobe >/dev/null 2>&1; then
  ok "$(ffmpeg -version 2>/dev/null | head -1 | cut -d' ' -f1-3)"
else
  if brew_install "FFmpeg" ffmpeg "免費，約 100 MB"; then
    hash -r
    if command -v ffmpeg >/dev/null 2>&1; then ok "$(ffmpeg -version | head -1 | cut -d' ' -f1-3)"; else bad "FFmpeg 裝了但找不到指令"; fi
  fi
fi
HAVE_FFMPEG=0
command -v ffmpeg >/dev/null 2>&1 && HAVE_FFMPEG=1

# ---------- Git ----------
step "Git"
if git --version >/dev/null 2>&1; then
  ok "$(git --version)"
else
  if brew_install "Git" git "免費"; then
    hash -r
    if git --version >/dev/null 2>&1; then ok "$(git --version)"; else bad "Git 裝了但找不到指令"; fi
  fi
fi

# ---------- Whisper ----------
step "Whisper（本機轉逐字稿，免費、不用金鑰）"
if command -v whisper-cli >/dev/null 2>&1; then
  ok "whisper-cpp 已安裝"
else
  if brew_install "Whisper（whisper-cpp）" whisper-cpp "免費，約 50 MB"; then
    hash -r
    if command -v whisper-cli >/dev/null 2>&1; then ok "whisper-cpp 安裝完成"; else bad "whisper-cpp 裝了但找不到 whisper-cli"; fi
  fi
fi

# ---------- HyperFrames ----------
hf() { npx --yes "hyperframes@${HF_VERSION}" "$@"; }

step "HyperFrames ${HF_VERSION}（HTML 圖卡、動畫、轉逐字稿）"
HAVE_HF=0
if [ "$HAVE_NODE" -ne 1 ]; then
  bad "HyperFrames 需要 Node.js，先把 Node.js 裝好"
elif [ "$MODE" = "check" ]; then
  if npx --no-install "hyperframes@${HF_VERSION}" --version >/dev/null 2>&1; then
    ok "HyperFrames ${HF_VERSION} 已下載"; HAVE_HF=1
  else
    bad "HyperFrames ${HF_VERSION} 還沒下載"
  fi
else
  # npx 第一次會把 CLI 下載到 npm 快取，不寫進系統資料夾
  if hf --version >/dev/null 2>&1; then
    ok "HyperFrames $(hf --version 2>/dev/null | tail -1)"; HAVE_HF=1
  else
    bad "HyperFrames 下載失敗（檢查網路後再跑一次）"
  fi
fi

if [ "$HAVE_HF" -eq 1 ] && [ "$MODE" != "check" ]; then
  if confirm "要現在準備 HyperFrames 算圖用的 Chrome 嗎？（免費，第一次約 100–200 MB；不準備的話，第一次算圖時才會下載）"; then
    if hf browser ensure >/dev/null 2>&1; then ok "算圖用 Chrome 就緒"; else bad "算圖用 Chrome 沒準備好（之後可跑 npx hyperframes@${HF_VERSION} browser ensure）"; fi
  else
    skip "HyperFrames 算圖用 Chrome（第一次算圖時才下載）"
  fi
fi

# ---------- Whisper 中文模型 ----------
step "Whisper 中文模型（${WHISPER_MODEL}）"
if [ "$HAVE_HF" -ne 1 ] || [ "$HAVE_FFMPEG" -ne 1 ]; then
  skip "先裝好 HyperFrames 和 FFmpeg 才能下載模型"
elif [ "$MODE" = "check" ]; then
  skip "模型在第一次轉逐字稿時下載（只檢查模式不下載）"
elif confirm "要現在下載 Whisper 中文模型並試跑一次嗎？（免費，約 500 MB；不下載的話，第一次轉逐字稿時才會下載）"; then
  TMPD="$(mktemp -d)"
  ffmpeg -loglevel error -f lavfi -i "sine=frequency=440:duration=2" -ar 16000 -ac 1 "$TMPD/test.wav"
  if (cd "$TMPD" && hf transcribe test.wav -m "$WHISPER_MODEL" -l zh --engine whisper --json >/dev/null 2>"$TMPD/err.log"); then
    ok "Whisper 中文模型就緒，試跑成功"
  else
    bad "Whisper 試跑失敗：$(tail -2 "$TMPD/err.log" | tr '\n' ' ')"
  fi
  rm -rf "$TMPD"
else
  skip "Whisper 中文模型（第一次轉逐字稿時才下載）"
fi

# ---------- HyperFrames 官方 skill ----------
step "HyperFrames 官方 skill"
if [ -d "$HOME/.claude/skills/hyperframes" ] || [ -d "$HOME/.agents/skills/hyperframes" ]; then
  ok "HyperFrames skill 已安裝（不動它）"
elif [ "$HAVE_HF" -ne 1 ]; then
  skip "先裝好 HyperFrames"
elif [ "$TEST_MODE" -eq 1 ] || [ "$MODE" = "check" ]; then
  skip "HyperFrames skill 還沒裝（這個模式不安裝）"
elif confirm "要安裝 HyperFrames 官方 skill 嗎？（免費，從 heygen-com/hyperframes 下載）"; then
  if hf skills update; then ok "HyperFrames skill 安裝完成"; else bad "HyperFrames skill 安裝失敗（之後可跑 npx hyperframes@${HF_VERSION} skills update）"; fi
else
  skip "HyperFrames 官方 skill"
fi

# ---------- 本工具包的 skill ----------
step "剪輯流程 skill"
install_kit_skills() {
  for root in "$TARGET_HOME/.claude/skills" "$TARGET_HOME/.agents/skills"; do
    mkdir -p "$root" || return 1
    for src in "$REPO_DIR"/skills/*/; do
      name="$(basename "$src")"
      [ -n "$name" ] || continue
      # 只會刪掉並換新本工具包自己的 skill 資料夾（video-kit、video-kit-setup）
      rm -rf "${root:?}/${name:?}"
      cp -R "$src" "$root/$name" || return 1
    done
  done
}
kit_skills_present() {
  for src in "$REPO_DIR"/skills/*/; do
    name="$(basename "$src")"
    [ -f "$TARGET_HOME/.claude/skills/$name/SKILL.md" ] || return 1
    cmp -s "$src/SKILL.md" "$TARGET_HOME/.claude/skills/$name/SKILL.md" || return 1
  done
}
if [ "$MODE" = "check" ]; then
  if kit_skills_present; then ok "剪輯流程 skill 已安裝，而且是最新版"; else bad "剪輯流程 skill 還沒裝，或不是這個版本"; fi
else
  if install_kit_skills; then
    ok "已放到 $TARGET_HOME/.claude/skills 與 $TARGET_HOME/.agents/skills"
  else
    bad "複製 skill 失敗"
  fi
fi

# ---------- Remotion 起手專案 ----------
step "Remotion 起手專案"
if [ "$WITH_REMOTION" -ne 1 ]; then
  skip "Remotion（你加了 --no-remotion）"
elif [ "$HAVE_NODE" -ne 1 ]; then
  bad "Remotion 需要 Node.js，先把 Node.js 裝好"
elif [ -f "$PROJECT_DIR/package.json" ] && [ -d "$PROJECT_DIR/node_modules/remotion" ]; then
  ok "Remotion 專案已存在：$PROJECT_DIR（不覆蓋）"
elif [ "$MODE" = "check" ]; then
  bad "Remotion 專案還沒建立：$PROJECT_DIR"
else
  cat <<'EOF'
  Remotion 不是開源軟體，請先看授權：https://www.remotion.dev/docs/license
  - 個人，或 3 人以下的公司：免費
  - 其他情況要自己向 Remotion 購買公司授權
  不想用 Remotion 也可以，整套流程只用 HyperFrames 也能做完。
EOF
  if confirm "我看過授權了，要建立 Remotion 專案嗎？（放在 $PROJECT_DIR，約 400 MB）"; then
    if [ ! -f "$PROJECT_DIR/package.json" ]; then
      mkdir -p "$PROJECT_DIR" && cp -R "$REPO_DIR/starter/." "$PROJECT_DIR/"
    fi
    if (cd "$PROJECT_DIR" && npm install --no-fund --no-audit); then
      ok "Remotion 專案建立完成：$PROJECT_DIR"
      echo "  準備 Remotion 算圖用的 Chrome"
      if (cd "$PROJECT_DIR" && npx remotion browser ensure >/dev/null 2>&1); then
        ok "Remotion 算圖用 Chrome 就緒"
      else
        bad "Remotion 的 Chrome 沒準備好（第一次算圖時會再自動下載）"
      fi
      if (cd "$PROJECT_DIR" && npx remotion still src/index.ts Short out/install-check.png --frame=45 >/dev/null 2>&1); then
        ok "Remotion 試算一格成功（$PROJECT_DIR/out/install-check.png）"
      else
        bad "Remotion 試算失敗（進專案資料夾跑 npx remotion still src/index.ts Short out/x.png 看錯誤）"
      fi
      echo "  Remotion 官方 skill 請在專案資料夾內自己跑一次：npx remotion skills add"
    else
      bad "npm install 失敗（進 $PROJECT_DIR 再跑一次 npm install 看錯誤）"
    fi
  else
    skip "Remotion 起手專案"
  fi
fi

# ---------- ElevenLabs 配音金鑰（選配） ----------
step "ElevenLabs 配音金鑰（選配）"
if [ -n "${ELEVENLABS_API_KEY:-}" ]; then
  ok "ElevenLabs 金鑰已設定（環境變數）"
elif [ "$TEST_MODE" -eq 0 ] && security find-generic-password -s ELEVENLABS_API_KEY >/dev/null 2>&1; then
  ok "ElevenLabs 金鑰已設定（鑰匙圈）"
elif [ "$MODE" = "check" ] || [ "$TEST_MODE" -eq 1 ] || [ ! -t 0 ]; then
  skip "ElevenLabs 金鑰還沒設定（只有配音會用到；之後可再跑一次這支腳本設定）"
else
  cat <<'NOTE'
  配音用 ElevenLabs，要你自己的帳號：https://elevenlabs.io
  - 有免費額度，用完要付費（費用由 ElevenLabs 收）
  - 金鑰在 ElevenLabs 網站的個人設定 → API Keys 產生
  - 金鑰會存進這台 Mac 的鑰匙圈，不會寫進任何檔案
  不配音可以跳過，剪輯和字幕都不需要它。
NOTE
  printf "  要現在設定嗎？ [y/N] "
  read -r ans
  case "$ans" in
    y|Y|yes|YES)
      echo "  貼上金鑰後按 Enter（畫面不會顯示你貼的內容）："
      if security add-generic-password -U -a "$USER" -s ELEVENLABS_API_KEY -w; then
        ok "ElevenLabs 金鑰已存進鑰匙圈"
      else
        bad "ElevenLabs 金鑰沒存成功（之後可再跑一次這支腳本）"
      fi ;;
    *) skip "ElevenLabs 金鑰（之後要配音再跑一次這支腳本設定）" ;;
  esac
fi

# ---------- 總結 ----------
echo
echo "================ 結果 ================"
printf "%s" "$RESULTS"
echo "通過 $PASS　失敗 $FAIL　略過 $SKIP"
if [ "$FAIL" -eq 0 ]; then
  echo
  echo "完成。重新開啟 Claude Code（或 Codex），然後說：「用 video-kit 幫我剪這支影片」。"
  exit 0
fi
echo
echo "有項目沒過。照上面每一行後面的說明處理，再跑一次這支腳本即可（已完成的不會重做）。"
exit 1
