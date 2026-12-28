# AI 剪輯工具包

把口播素材（或只是一個主題）交給 Claude Code（或 Codex），讓它照固定流程做成 9:16 直式短影音：想鉤子與結構、轉逐字稿、挑剪點、配音、上字幕、加字卡、出片。

這個 repo 裝好之後，你的電腦會有：

| 工具 | 用來做什麼 | 費用 |
|---|---|---|
| Node.js | 跑 HyperFrames 和 Remotion | 免費 |
| FFmpeg | 轉檔、壓縮、量響度 | 免費 |
| Whisper | 在自己電腦上把講話轉成逐字稿，不用金鑰 | 免費 |
| HyperFrames | 用 HTML 做圖卡和動畫 | 本機使用免費 |
| Remotion 起手專案 | 字幕、綜藝字卡、剪接、出片 | 個人與 3 人以下公司免費，[其他情況要買授權](https://www.remotion.dev/docs/license) |
| ElevenLabs 配音（選配） | 沒有口播時用 AI 配旁白，字幕自動對齊配音 | 要自己的 ElevenLabs 帳號；有免費額度，用完要付費 |
| 網頁分鏡板 | 每一鏡可以預覽、按通過或要修改、寫意見，匯出回饋貼回給 AI | 免費 |
| `video-kit` skill | 教 AI 照流程做片：短影音思考邏輯、剪輯、配音、字幕、分鏡板 | 免費 |
| `video-kit-setup` skill | 教 AI 檢查環境 | 免費 |

剪輯、逐字稿、字幕、算圖都在你的電腦上跑，不需要 API 金鑰。只有配音要 ElevenLabs 金鑰，安裝最後一步會問你要不要設定，可以跳過。

## 安裝

需要約 2 GB 硬碟空間和網路。已經裝過的工具不會重裝，腳本可以重複跑。

### Mac

```bash
git clone https://github.com/and3330/ai-video-editing-kit.git
```

```bash
cd ai-video-editing-kit && ./install.sh
```

沒有 `git` 的話，在 GitHub 頁面按 **Code → Download ZIP**，解壓縮後在那個資料夾開終端機跑 `./install.sh`。

### Windows

```powershell
git clone https://github.com/and3330/ai-video-editing-kit.git
```

```powershell
cd ai-video-editing-kit; powershell -ExecutionPolicy Bypass -File .\install.ps1
```

### 安裝選項

| Mac | Windows | 效果 |
|---|---|---|
| `./install.sh` | `install.ps1` | 每一項先問，同意才裝 |
| `./install.sh --yes` | `-Yes` | 一鍵安裝：全部同意，不再詢問（只有 ElevenLabs 金鑰那一步會問你） |
| `./install.sh --check` | `-Check` | 只檢查缺什麼，不安裝 |
| `--no-remotion` | `-NoRemotion` | 不裝 Remotion |
| `--project-dir <資料夾>` | `-ProjectDir <資料夾>` | Remotion 專案放哪（預設 `~/Developer/video-kit`） |

裝完最後會列出每一項是通過、失敗還是略過。有失敗的，照那一行的說明處理後再跑一次。

要 fork 也可以：fork 之後 clone 自己那一份，就能改流程、改品牌設定，之後再跑一次安裝腳本把你改過的 skill 裝進去。

## 開始剪

1. 重新開啟 Claude Code。
2. 把素材放在一個資料夾，然後說：

   > 用 video-kit 幫我把 `~/Movies/talk.mp4` 剪成 45 秒的短影音

3. AI 會先給你看剪輯計畫（鉤子、每一段、字卡），你同意後它會做一頁**網頁分鏡板**並幫你打開。
4. 在分鏡板上每一鏡按「通過」或「要修改」、寫意見，按右上角「匯出回饋」，把文字貼回給 AI。
5. 每一鏡都通過後出完整預覽，你說可以再出 1080p 定稿。

沒有口播素材也可以：

> 用 video-kit 幫我做一支 40 秒的短影音，主題是「用 AI 回客服訊息每天省三小時」，用配音

AI 會先寫腳本給你看，你同意後才配音（配音會扣你的 ElevenLabs 額度，它會先告訴你大約幾個字元）。

只有照片也可以：

> 用 video-kit 把這個資料夾的照片做成一支 30 秒的短影音，這是我們咖啡店從裝修到開幕的過程

AI 會先看每張照片、問你照片背後的事（誰、在哪、發生什麼），再寫旁白腳本給你看。成片有轉場、照片慢動態、配音和字幕；不想要旁白也可以只配音樂。

### ElevenLabs 金鑰

到 [ElevenLabs](https://elevenlabs.io) 網站的個人設定 → API Keys 產生一把，然後重跑安裝腳本，在最後一步貼上。Mac 存在鑰匙圈，Windows 存成你帳號的環境變數，都不會寫進專案檔案。**不要把金鑰貼給 AI。**

換成自己的品牌：改 Remotion 專案裡的 `src/brand.ts`（顏色、字型、logo）。

## 裡面有什麼

```
install.sh / install.ps1    安裝腳本（Mac／Windows）
skills/video-kit/           剪輯流程
  references/short-video-logic.md   短影音思考邏輯（鉤子、結構、節奏、腳本）
  references/voiceover.md           ElevenLabs 配音
  references/captions.md            字幕
  references/photo-story.md         照片故事片（故事骨架、轉場、照片動態）
skills/video-kit-setup/     環境檢查
starter/                    Remotion 起手專案（字幕、字卡、剪輯表、配音腳本、分鏡板腳本）
THIRD-PARTY.md              用到的外部軟體與授權
```

安裝腳本會把 `skills/` 複製到 `~/.claude/skills/` 和 `~/.agents/skills/`，把 `starter/` 複製到 `~/Developer/video-kit`。Node.js、FFmpeg、Whisper、HyperFrames、Remotion 都是從各自的官方來源下載，這個 repo 沒有夾帶它們的程式。

## 移除

- skill：刪掉 `~/.claude/skills/video-kit`、`~/.claude/skills/video-kit-setup`，以及 `~/.agents/skills/` 下同名的兩個資料夾。
- Remotion 專案：刪掉 `~/Developer/video-kit`。
- ElevenLabs 金鑰：Mac 開「鑰匙圈存取」刪掉 `ELEVENLABS_API_KEY`；Windows 到「編輯帳戶的環境變數」刪掉同名變數。
- Node.js、FFmpeg、Whisper：Mac 用 `brew uninstall node ffmpeg whisper-cpp`；Windows 到「設定 → 應用程式」移除。
