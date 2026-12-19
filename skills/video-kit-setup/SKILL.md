---
name: video-kit-setup
description: 檢查這台電腦的剪輯環境有沒有裝好（Node.js、FFmpeg、Whisper、HyperFrames、Remotion 起手專案、ElevenLabs 配音金鑰），並告訴使用者缺什麼、怎麼補。使用者說「檢查剪輯環境」「剪輯工具裝好了嗎」「video-kit 不能用」，或第一次在這台電腦剪片時使用。只檢查和說明，不剪片。
---

# 剪輯環境檢查

## 規則

- 這個 skill **只檢查**。要安裝東西時，請使用者自己跑工具包的安裝腳本，或先說明要裝什麼、多大、要不要錢，使用者同意後才裝。
- 不用 `sudo`／系統管理員權限替使用者安裝，不改系統設定。
- 剪輯、逐字稿、字幕、算圖都不需要金鑰。只有 ElevenLabs 配音要使用者自己的金鑰。
- 金鑰由使用者自己在終端機設定。不要請使用者把金鑰貼到對話裡，不要把金鑰寫進檔案或印出來。

## 檢查

依序跑，記下每一項的結果：

```bash
node -v                                   # 要 v22 以上
ffmpeg -version | head -1
ffprobe -version | head -1
git --version
npx --yes hyperframes@0.10.49 doctor --json
```

`doctor --json` 裡看這幾項的 `ok`：`Node.js`、`FFmpeg`、`FFprobe`、`whisper-cpp`、`Chrome`。Docker、TTS、BGM 沒裝沒關係，這套流程用不到。

Windows 把 `npx` 換成 `npx.cmd`。Windows 上 `whisper-cpp` 顯示沒裝是正常的，第一次轉逐字稿時 HyperFrames 會自己下載。

Remotion 起手專案：

```bash
ls ~/Developer/video-kit/package.json ~/Developer/video-kit/node_modules/remotion/package.json
```

兩個都在才算裝好。使用者可能放在別的資料夾，找不到就問。沒裝 Remotion 不算錯，流程可以只用 HyperFrames。

ElevenLabs 配音（選配）：在 Remotion 專案資料夾裡跑

```bash
node scripts/tts.mjs usage
```

印出方案和剩餘字元就是設定好了。報「找不到 ElevenLabs 金鑰」代表還沒設定；使用者不需要配音的話，這一項不算缺。

## 回報

用一張表告訴使用者：每一項是「好了」還是「缺」，缺的那項怎麼補。

| 缺什麼 | 怎麼補 |
|---|---|
| 任何一項 | 回到工具包資料夾再跑一次安裝腳本，已經裝好的不會重裝。Mac：`./install.sh`；Windows：`powershell -ExecutionPolicy Bypass -File .\install.ps1` |
| 只想看缺什麼 | Mac：`./install.sh --check`；Windows 加 `-Check` |
| 算圖用的 Chrome | `npx hyperframes@0.10.49 browser ensure`；Remotion 專案內 `npx remotion browser ensure` |
| Whisper 中文模型 | 不用另外裝，第一次轉逐字稿會自動下載（約 500 MB） |
| Remotion 官方 skill | 在 Remotion 專案資料夾內跑 `npx remotion skills add` |
| ElevenLabs 金鑰 | 到 ElevenLabs 網站的個人設定 → API Keys 產生一把。Mac：請使用者自己在終端機跑 `security add-generic-password -U -a "$USER" -s ELEVENLABS_API_KEY -w`，照提示輸入；Windows：重跑安裝腳本，在 ElevenLabs 那一步輸入 |
| 還沒選配音的聲音 | 專案內跑 `node scripts/tts.mjs voices`，選好寫進 `vo.config.json` |

## 常見問題

| 狀況 | 原因與處理 |
|---|---|
| `node -v` 版本太舊 | 電腦上有舊版 Node 排在前面。Mac：`brew install node` 後重開終端機；Windows：重跑安裝腳本 |
| 裝完還是說找不到指令 | 關掉終端機重開，讓新的 PATH 生效 |
| 逐字稿是英文 | 忘了加 `-m small -l zh` |
| 字幕變方框 | 電腦沒有繁體中文字型。Mac 內建蘋方、Windows 內建微軟正黑體，正常不會發生；發生時在 `src/brand.ts` 換成電腦上有的字型 |
| Remotion 算圖很慢或卡住 | 先出預覽（`npm run preview`）確認內容，再出定稿；關掉其他吃記憶體的程式 |
| 配音報 401 | 金鑰打錯或已失效，請使用者重新設定一次 |
| 配音報額度不足 | ElevenLabs 這個月的字元用完了；要不要升級方案由使用者決定 |
| Remotion 授權 | 個人和 3 人以下公司免費，其他情況要自己買：https://www.remotion.dev/docs/license 。要不要買由使用者決定 |
