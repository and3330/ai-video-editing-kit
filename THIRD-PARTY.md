# 用到的外部軟體

這個 repo 只有安裝腳本、skill 說明檔和一個 Remotion 起手專案的原始碼。下面的軟體都不在 repo 裡，由安裝腳本從官方來源下載到你的電腦，各自適用自己的授權。

| 軟體 | 來源 | 授權 |
|---|---|---|
| Node.js | https://nodejs.org （Mac 經 Homebrew、Windows 經 winget） | MIT |
| FFmpeg | https://ffmpeg.org （Mac 經 Homebrew；Windows 經 winget 的 Gyan.FFmpeg） | LGPL／GPL |
| Git | https://git-scm.com | GPL-2.0 |
| whisper.cpp | https://github.com/ggml-org/whisper.cpp （Mac 經 Homebrew 的 `whisper-cpp`；Windows 由 HyperFrames 下載） | MIT |
| Whisper 模型 | OpenAI Whisper，由 HyperFrames 在第一次轉逐字稿時下載 | MIT |
| HyperFrames | https://github.com/heygen-com/hyperframes （npm `hyperframes`） | Apache-2.0 |
| Remotion | https://github.com/remotion-dev/remotion （npm `remotion`、`@remotion/cli`） | [Remotion License](https://www.remotion.dev/docs/license)，不是開源授權 |
| React | https://react.dev | MIT |
| ElevenLabs（選配） | https://elevenlabs.io ，線上服務，用你自己的帳號與金鑰 | ElevenLabs 服務條款；配出來的聲音能不能商用依你的方案而定 |
| Homebrew（Mac） | https://brew.sh | BSD-2-Clause |

## Remotion 授權提醒

Remotion 對個人和 3 人以下的公司免費；超過的公司要向 Remotion 購買公司授權。使用前請自己確認符合哪一種：https://www.remotion.dev/docs/license

不想用 Remotion 的話，安裝時加 `--no-remotion`（Windows：`-NoRemotion`），流程可以只用 HyperFrames 完成。
