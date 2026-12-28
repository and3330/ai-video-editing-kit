---
name: video-kit
description: 做 9:16 直式短影音的完整流程：先想清楚鉤子與結構，本機 Whisper 轉逐字稿找剪點，ElevenLabs 配音，Remotion 上字幕與綜藝字卡，HyperFrames 做圖卡，產生網頁分鏡板讓使用者逐鏡審，再出預覽與 1080p 定稿。使用者給影片素材說「幫我剪」「剪成短影音」「剪成廣告」「上字幕」，給一批照片說「用這些照片做一支影片」「照片做成故事」，或沒有素材說「幫我做一支短影音」「幫我配音」「寫短影音腳本」時使用。
---

# 直式短影音剪輯流程

成品：1080×1920、30fps 的直式短片，有逐句字幕（黃色強調詞）、跳出字卡、轉場，照片會慢慢推近或平移。

三種做法，可以混用：

| 做法 | 什麼時候用 | 聲音來源 |
|---|---|---|
| 口播剪輯 | 使用者給了講話的影片 | 素材原聲 |
| 配音片 | 沒有口播，只有主題、文章、畫面素材 | ElevenLabs 配音 |
| 照片故事片 | 使用者給的是一批照片 | ElevenLabs 配音，或只配音樂 |

剪輯、逐字稿、字幕、算圖都在本機跑，不需要金鑰：FFmpeg、Whisper（透過 HyperFrames 的 `transcribe`）、HyperFrames、Remotion。只有配音要使用者自己的 ElevenLabs 帳號。

## 先讀這幾份

| 什麼時候 | 讀哪份 |
|---|---|
| 每支片動手之前 | `references/short-video-logic.md`（鉤子、結構、留哪些話、節奏、腳本寫法） |
| 要配音時 | `references/voiceover.md`（ElevenLabs 金鑰、選聲音、配音、放進剪輯表） |
| 寫字幕時 | `references/captions.md`（斷句、強調詞、對時、樣式、輸出 .srt） |
| 素材是照片時 | `references/photo-story.md`（看照片、問事實、故事骨架、一張照片一句話、轉場與照片動態） |

## 鐵則

- 原始素材只讀不改，所有輸出放在專案資料夾。
- 成品是草稿。沒有使用者親口同意，不發布、不上傳、不花錢。
- 不要自己安裝軟體。缺工具就用 `video-kit-setup` skill 檢查，並請使用者跑安裝腳本。
- 不要加 `--engine heygen`、不要用雲端算圖：那些會扣費。
- ElevenLabs 配音會扣使用者的額度：送出前先講這次大約幾個字元，等使用者同意。
- 金鑰由使用者自己在終端機設定。不要請使用者把金鑰貼到對話裡，不要把金鑰寫進檔案或印出來。
- 聽不清楚的詞、人名、品牌名、數字，不要猜，列出來問使用者。
- 畫面上出現別人的姓名、帳號餘額、私人對話時，先提醒使用者要不要遮。

## 0. 開工前

1. 第一次在這台電腦剪片，先用 `video-kit-setup` skill 確認環境。
2. 找到 Remotion 專案資料夾（安裝腳本預設放在 `~/Developer/video-kit`；Windows 是 `%USERPROFILE%\Developer\video-kit`）。沒有這個資料夾代表使用者沒裝 Remotion，改走〈只用 HyperFrames〉那一節。
3. 讀 `references/short-video-logic.md`，回答裡面的四個問題（給誰看、卡在哪、帶走什麼、要他做什麼）。使用者已經講過的不要重問，答不出來的才問。
4. 判斷做法：有口播素材走第 1–2 步；沒有口播素材跳到〈配音片〉那一節，寫完腳本、配好音再回到第 3 步。

## 1. 收素材

```bash
ffprobe -v error -show_entries format=duration:stream=codec_type,width,height,r_frame_rate -of default=nw=1 "<素材>"
```

- 記下長度、解析度、fps。直式 1080×1920 最順；橫式會被置中裁切，先告訴使用者。
- 把素材複製到 Remotion 專案的 `public/`，檔名用英數（例：`talk.mp4`）。
- 單檔超過 500 MB 時先壓一份工作檔再剪：
  ```bash
  ffmpeg -i "<素材>" -vf "scale=-2:1920" -c:v libx264 -crf 20 -c:a aac -b:a 192k public/talk.mp4
  ```

## 2. 逐字稿與剪點

在專案資料夾跑：

```bash
npx hyperframes@0.10.49 transcribe public/talk.mp4 -m small -l zh --engine whisper --json
```

- 中文一定要加 `-m small -l zh`。預設模型只認英文，不加會把中文翻成英文。
- 第一次會下載模型（約 500 MB），之後就不用。
- 結果有每個字的起訖秒數；指令輸出會寫出逐字稿存在哪。
- Whisper 的中文常是簡體，字幕要自己改成繁體和台灣用字（軟體、影片、重複）。
- 專有名詞常聽錯，對照使用者給的名稱修正。

讀完逐字稿後照 `references/short-video-logic.md` 挑段落：

1. **鉤子**：全片最有力的一句，可以從後面挪到最前面。素材裡沒有夠力的句子時，告訴使用者，建議補一句配音當開場。
2. **留人**：痛點，或預告看完能得到什麼。
3. **給東西**：步驟、案例或數字，最多三段。
4. **行動**：只放一個。

每一句都問「刪掉它，觀眾會少知道什麼」，答案是不會就刪。每段的 `from` 對到第一個字開始，`to` 對到最後一個字結束再加 0.1 秒。

用 `references/short-video-logic.md` 最後那個格式把剪輯計畫給使用者看，**等使用者同意再往下做**。使用者說「直接做」就跳過這一步。

## 3. 分鏡：字幕、字卡、圖卡

每一段決定三件事：

| 項目 | 怎麼做 |
|---|---|
| 字幕 | 照實際講的話寫，用 `/` 斷句，每句 6–12 個字；`{大括號}` 包住要變黃色的強調詞，每句最多一個。細節看 `references/captions.md` |
| 字卡 | 一段最多一張，8 個字以內。開場和結尾用上方大字卡（`pos: 'top'`），中間用下方標籤（`pos: 'low'`） |
| 圖卡 | 口白講到數字、比較、步驟時，用 HyperFrames 做一張 2–4 秒的圖卡插進去（見第 5 節）。不是每段都需要 |

字卡不要蓋到臉。臉在畫面上方的素材，字卡改用 `pos: 'low'`。

## 4. 用 Remotion 剪

每支片只改專案裡的 `src/edit.ts`：

```ts
export const EDIT = {
  video: 'talk.mp4',            // public/ 裡的檔名
  segments: [
    {
      from: 42.18, to: 45.9,    // 原始素材的秒數
      caption: '你每天花{三小時}/在回一樣的訊息',
      card: {text: '每天浪費 3 小時', pos: 'top', color: 'danger'},
      zoom: [1, 1.08],          // 慢慢推近，可不寫
      role: '鉤子',             // 這一鏡的任務，顯示在分鏡板上
    },
    // 依成片順序往下排
  ],
};
```

- 配音段寫成 `{vo: 's1', bg: 'broll.mp4', caption: '…'}`：長度自動等於配音長度，字幕照配音的逐字時間出現。口播段和配音段可以混排。
- 背景音樂：`music: {file: 'bgm.mp3', volume: 0.1}`。
- `card` 可加 `at`（這段開始後第幾秒跳出）和 `hold`（停留秒數）。
- 顏色、字型、logo 在 `src/brand.ts` 改。logo 檔放 `public/`，在 `BRAND.logo` 填檔名。
- 需要新的畫面元件（進度條、數字跳動、片尾卡）時，在 `src/components/` 新增，不要改壞現有的 `Caption`、`TitleCard`。寫 Remotion 程式前，專案內如果有 `remotion-best-practices` skill 就先讀它。

改完先跑：

```bash
npm run check                                              # 型別檢查，要沒有錯誤
npx remotion still src/index.ts Short out/s1.png --frame=45   # 每段各抽一格看
```

抽格時實際打開圖片看：字有沒有變方框、字幕有沒有超出畫面、字卡有沒有蓋到臉。自己看過沒問題，再做分鏡板給使用者審。

## 4.5 網頁分鏡板：給使用者逐鏡審

每支片都要做，除非使用者說「直接做」「不用分鏡板」。

```bash
npm run storyboard -- --title "片名"
```

- 會照 `src/edit.ts` 把每一鏡算成一小段預覽，產生 `out/storyboard/index.html`。
- 每一鏡顯示：第幾鏡、任務（`role`）、在成片裡的時間、來源、配音文字、字幕、字卡，還有可以播放的預覽。
- 鏡數很多、想先快速對方向時加 `--stills`，每鏡只出一張圖。
- 配音段要先配好音才能產生分鏡板；還沒配音、只想先對畫面和字卡時，先把那幾段寫成口播段或色塊底。

做好之後：

1. 幫使用者打開（Mac：`open out/storyboard/index.html`；Windows：`start out\storyboard\index.html`），並告訴他檔案在哪。
2. 請他每一鏡按「通過」或「要修改」、寫意見，最後按右上角「匯出回饋」，把那段文字貼回來。
3. 照回饋改 `src/edit.ts`（要重配音的段落照 `references/voiceover.md`），只改他標「要修改」的鏡，通過的不要動。
4. 改完重跑分鏡板，請他再看有改的那幾鏡。全部通過才往下出完整預覽。

全部通過後：

```bash
npm run preview                                            # 出 540×960 完整預覽 out/preview.mp4
```

## 5. 用 HyperFrames 做圖卡（需要時）

圖卡是獨立的小片段，做完當成素材放回 Remotion。做之前先讀 `hyperframes` skill，照它的流程做。重點：

```bash
npx hyperframes@0.10.49 init cards/step-card --resolution portrait --non-interactive
# 寫好 HTML 之後
npx hyperframes@0.10.49 check --json
npx hyperframes@0.10.49 render --quality looks --output ../../public/card-steps.mp4
```

圖卡的顏色和字型要跟 `src/brand.ts` 一致。放回 Remotion 的做法：把圖卡當成另一支素材，在 `src/Short.tsx` 的對應位置加一個 `<Sequence>` 播放它。

## 6. 聲音

- 口播片以原聲為主。要補旁白、補開場鉤子，或整支都用配音時，照 `references/voiceover.md` 用 ElevenLabs 配。
- 背景音樂只用使用者提供的，或授權明確可商用的（CC0），並記下出處。
- 音樂音量要比人聲低很多（`volume` 0.08–0.15），不能蓋過講話。
- 出片後量響度，目標約 −16 LUFS：
  ```bash
  ffmpeg -i out/final.mp4 -af loudnorm=print_format=summary -f null - 2>&1 | tail -12
  ```

## 7. 自己先檢查

給使用者看之前，逐項確認：

- [ ] 前 3 秒是鉤子，沒有打招呼和自我介紹
- [ ] 每 2–4 秒畫面有變化，沒有超過 5 秒完全不動的地方
- [ ] 行動呼籲只有一個，嘴巴講和字卡同時出現
- [ ] 總長符合使用者要的長度
- [ ] 配音沒有唸錯的字，停頓自然
- [ ] 每個剪點前後的字沒有被切掉（聽一次預覽的每個接點）
- [ ] 字幕和講的話對得上，沒有簡體字、錯字
- [ ] 字卡沒蓋到臉，沒有超出畫面
- [ ] 沒有黑畫面、空白段
- [ ] 沒有露出不該露的資訊

把分鏡板（或完整預覽）的位置告訴使用者，並列出你不確定的詞和你做的取捨（刪了哪段、為什麼）。

## 8. 定稿

分鏡板每一鏡都通過、使用者也說完整預覽可以之後：

```bash
npm run final        # out/final.mp4，1080×1920
ffprobe -v error -show_entries format=duration:stream=codec_type,width,height -of default=nw=1 out/final.mp4
```

確認解析度是 1080×1920、有聲音軌、長度正確，再把檔案複製成有意義的檔名（例：`三個省時技巧_短影音_1080p_2026-01-15.mp4`），告訴使用者檔案在哪。發布由使用者自己來。

## 配音片（沒有口播素材）

1. **想清楚再寫**：照 `references/short-video-logic.md` 回答四個問題，選一種鉤子。
2. **寫腳本**：每秒 4–5 個字估長度（45 秒約 180–220 字）。分段，一段對應一個畫面，每段標：要唸的字、畫面、字卡。
3. **給使用者看腳本，等他同意**。同意前不要配音，配音會扣額度。
4. **配音**：照 `references/voiceover.md`，把每段寫進 `vo-script.json`，講清楚總字元數，使用者同意後跑 `node scripts/tts.mjs batch vo-script.json`。
5. **準備畫面**：使用者給的影片或圖片放 `public/`；沒有畫面的段落用 HyperFrames 做圖卡（第 5 節），或先用色塊底加大字卡。
6. **排剪輯表**：`src/edit.ts` 每段寫 `{vo: 'id', bg: '檔名', caption: '…', card: {…}}`，`video` 留 `null`。
7. 接回第 4 節的檢查與預覽，再走第 6–8 步。

## 照片故事片（素材是一批照片）

照片不會說話，故事要先寫出來。先讀 `references/photo-story.md`，照下面做：

1. **看照片**：每一張實際打開看，記下內容、直式或橫式、主體位置；量尺寸決定 `fit`。照片複製進起手專案的 `public/`，用好認的檔名。
2. **問事實**：誰、在哪、發生什麼事、結果、有沒有數字、看完要觀眾做什麼。照片看不出來的事不能自己編。
3. **選骨架、寫旁白**：從前後對比、一段過程、一個人的故事、清單、幕後揭露挑一種。開場用最強的那張。一張照片一句旁白，講照片上看不到的事。
4. **給使用者看腳本表（鏡號、照片、旁白、字卡），等他同意**。同意前不要配音。
5. **配音**：照 `references/voiceover.md`。使用者不要旁白、只要配音樂時跳過這步，段落用 `dur` 或每張 2.5 秒。
6. **排剪輯表**：`src/edit.ts` 每段寫 `{vo, photos: [...], caption, transition}`，`video` 留 `null`。整支片用 `transition` 選一種預設轉場，其他只在有意義的地方用。
7. 接回第 4 節的檢查，照片片多抽「每張照片一格」和「轉場中間一格」看，再做分鏡板、預覽、定稿。

口播片也可以穿插照片：在口播段加 `photos`，畫面換成照片，聲音還是口播原聲。

## 只用 HyperFrames（沒裝 Remotion 時）

流程第 1、2、3、6、7 步相同，第 4 步改成：

1. `npx hyperframes@0.10.49 init <專案名> --resolution portrait --video <素材> --model small --language zh`
2. 讀 `hyperframes` skill，用它的字幕與疊圖做法（`references/captions.md`、`references/overlays.md`）排剪點、字幕和字卡。
3. `check --json` 全過 → `snapshot` 抽格看 → `render --quality draft` 出預覽 → 使用者同意後 `render --quality delivery` 出定稿。

## 常見調整

| 使用者說 | 怎麼做 |
|---|---|
| 再快一點 | 先刪最弱的一段。真的要整體加速才用：`ffmpeg -i out/final.mp4 -filter_complex "[0:v]setpts=PTS/1.2[v];[0:a]atempo=1.2[a]" -map "[v]" -map "[a]" -c:v libx264 -crf 18 -c:a aac out/final-1.2x.mp4` |
| 字幕太大／太小 | 改 `src/components/Caption.tsx` 的 `fontSize` |
| 換顏色、加 logo | 改 `src/brand.ts` |
| 改字幕文字 | 改 `src/edit.ts` 的 `caption`，重跑預覽 |
| 配音唸錯、想改台詞 | 改 `vo-script.json` 那一段的字，重跑 `node scripts/tts.mjs batch vo-script.json`（只重配有改的段落），同步改 `caption` |
| 換一個聲音 | `node scripts/tts.mjs voices` 選好後改 `vo.config.json`，重跑配音（會全部重配，先講字元數） |
| 加背景音樂 | 音樂檔放 `public/`，在 `src/edit.ts` 加 `music` |
| 要 .srt 字幕檔 | 看 `references/captions.md` 最後一節 |
| 這句不要 | 從 `segments` 刪掉那一段，重跑預覽 |
| 轉場太花／想換轉場 | 改 `src/edit.ts` 的 `transition`（整支片）或某一段的 `transition`；要慢一點改 `transitionSeconds` |
| 照片被裁掉、臉被切到 | 那張照片改 `fit: 'blur'`（整張顯示），或加 `focus: 'center top'` 保住上方 |
| 照片不要動／動的方向不對 | 那張照片寫 `move: 'none'`，或指定 `in`／`out`／`left`／`right`／`up`／`down` |
| 這張照片停久一點 | 把它拆成自己一段，配一句長一點的旁白，或用 `dur` 指定秒數 |
| 貼回一段【分鏡回饋】 | 照每一鏡的意見改 `src/edit.ts`，只改標「要修改」的鏡，改完重跑 `npm run storyboard` |
