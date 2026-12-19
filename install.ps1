# AI 剪輯工具包安裝腳本（Windows，PowerShell 5.1 以上）
# 會檢查並補齊：Node.js、FFmpeg、Git、Whisper、HyperFrames、Remotion 起手專案、剪輯 skill，
# 最後可選擇設定 ElevenLabs 配音金鑰。
# 已經有的不會重裝，可以重複執行。
#
# 用法（在這個資料夾開 PowerShell）：
#   powershell -ExecutionPolicy Bypass -File .\install.ps1              一步一步問，同意才裝
#   powershell -ExecutionPolicy Bypass -File .\install.ps1 -Yes         全部同意，不再詢問
#   powershell -ExecutionPolicy Bypass -File .\install.ps1 -Check       只檢查，不安裝
#   加 -NoRemotion 不裝 Remotion；加 -ProjectDir <資料夾> 指定 Remotion 專案位置
#
# 測試用：先設 $env:KIT_HOME = '<資料夾>'，skill 和專案會寫到該資料夾，並且不安裝系統軟體。

param(
  [switch]$Yes,
  [switch]$Check,
  [switch]$NoRemotion,
  [string]$ProjectDir = ''
)

$HfVersion = '0.10.49'
$WhisperModel = 'small'
$NodeMin = 22

$RepoDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$TestMode = [bool]$env:KIT_HOME
$TargetHome = if ($TestMode) { $env:KIT_HOME } else { $env:USERPROFILE }
if (-not $ProjectDir) { $ProjectDir = Join-Path $TargetHome 'Developer\video-kit' }

$script:Pass = 0; $script:Fail = 0; $script:Skip = 0
$script:Results = @()
function Ok($m)   { $script:Pass++; $script:Results += "  [通過] $m"; Write-Host "  v $m" -ForegroundColor Green }
function Bad($m)  { $script:Fail++; $script:Results += "  [失敗] $m"; Write-Host "  x $m" -ForegroundColor Red }
function Skip($m) { $script:Skip++; $script:Results += "  [略過] $m"; Write-Host "  - $m" -ForegroundColor DarkGray }
function Step($m) { Write-Host ''; Write-Host "== $m" }

function Confirm-Step($question) {
  if ($Yes) { return $true }
  if ($Check) { return $false }
  $ans = Read-Host "  $question [y/N]"
  return ($ans -match '^(y|yes)$')
}

function Has($name) { return [bool](Get-Command $name -ErrorAction SilentlyContinue) }

# 安裝後把新的 PATH 讀進這個視窗，不用重開
function Refresh-Path {
  $machine = [Environment]::GetEnvironmentVariable('Path', 'Machine')
  $user = [Environment]::GetEnvironmentVariable('Path', 'User')
  $env:Path = "$machine;$user"
}

function CanInstallSystem { return (-not $Check) -and (-not $TestMode) }

# 用 winget 裝：Winget-Install <顯示名稱> <套件 id> <說明> <額外參數>
function Winget-Install($label, $id, $note, $extra) {
  if (-not (Has 'winget')) {
    Bad "$label 沒裝，而且這台電腦沒有 winget（到 Microsoft Store 更新「應用程式安裝程式」）"
    return $false
  }
  if ((CanInstallSystem) -and (Confirm-Step "要安裝 $label 嗎？（$note）")) {
    $wingetArgs = @('install', '--id', $id, '-e', '--accept-source-agreements', '--accept-package-agreements') + $extra
    & winget @wingetArgs
    Refresh-Path
    return $true
  }
  Bad "$label 沒裝（手動安裝：winget install --id $id -e）"
  return $false
}

function Node-Major {
  if (-not (Has 'node')) { return 0 }
  $v = (& node -v) -replace '^v', ''
  return [int]($v.Split('.')[0])
}

Write-Host 'AI 剪輯工具包安裝（Windows）'
if ($Check) { Write-Host '模式：只檢查，不安裝' }
if ($TestMode) { Write-Host "測試模式：寫入 $TargetHome，不安裝系統軟體" }

# ---------- Node.js ----------
Step "Node.js（要 $NodeMin 以上）"
if ((Node-Major) -ge $NodeMin) {
  Ok "Node.js $(& node -v)"
} else {
  if (Winget-Install 'Node.js' 'OpenJS.NodeJS.LTS' '免費；會跳出系統管理員確認視窗' @()) {
    if ((Node-Major) -ge $NodeMin) { Ok "Node.js $(& node -v)" } else { Bad 'Node.js 裝完還是找不到，請關掉這個視窗重開再跑一次' }
  }
}
$HaveNode = (Node-Major) -ge $NodeMin

# ---------- FFmpeg ----------
Step 'FFmpeg'
if ((Has 'ffmpeg') -and (Has 'ffprobe')) {
  Ok ((& ffmpeg -version | Select-Object -First 1) -replace ' Copyright.*', '')
} else {
  if (Winget-Install 'FFmpeg' 'Gyan.FFmpeg' '免費，約 200 MB' @('--scope', 'user')) {
    if (Has 'ffmpeg') { Ok 'FFmpeg 安裝完成' } else { Bad 'FFmpeg 裝完還是找不到，請關掉這個視窗重開再跑一次' }
  }
}
$HaveFfmpeg = Has 'ffmpeg'

# ---------- Git ----------
Step 'Git'
if (Has 'git') {
  Ok (& git --version)
} else {
  if (Winget-Install 'Git' 'Git.Git' '免費；會跳出系統管理員確認視窗' @()) {
    if (Has 'git') { Ok (& git --version) } else { Bad 'Git 裝完還是找不到，請關掉這個視窗重開再跑一次' }
  }
}

# ---------- HyperFrames ----------
# Windows 一律用 npx.cmd，避開 PowerShell 擋 .ps1 的問題
function Hf { & npx.cmd --yes "hyperframes@$HfVersion" @args }

Step "HyperFrames $HfVersion（HTML 圖卡、動畫、轉逐字稿）"
$HaveHf = $false
if (-not $HaveNode) {
  Bad 'HyperFrames 需要 Node.js，先把 Node.js 裝好'
} elseif ($Check) {
  & npx.cmd --no-install "hyperframes@$HfVersion" --version *> $null
  if ($LASTEXITCODE -eq 0) { Ok "HyperFrames $HfVersion 已下載"; $HaveHf = $true } else { Bad "HyperFrames $HfVersion 還沒下載" }
} else {
  Hf --version *> $null
  if ($LASTEXITCODE -eq 0) { Ok "HyperFrames $HfVersion"; $HaveHf = $true } else { Bad 'HyperFrames 下載失敗（檢查網路後再跑一次）' }
}

if ($HaveHf -and -not $Check) {
  if (Confirm-Step '要現在準備 HyperFrames 算圖用的 Chrome 嗎？（免費，第一次約 100–200 MB；不準備的話，第一次算圖時才會下載）') {
    Hf browser ensure *> $null
    if ($LASTEXITCODE -eq 0) { Ok '算圖用 Chrome 就緒' } else { Bad "算圖用 Chrome 沒準備好（之後可跑 npx hyperframes@$HfVersion browser ensure）" }
  } else {
    Skip 'HyperFrames 算圖用 Chrome（第一次算圖時才下載）'
  }
}

# ---------- Whisper ----------
Step "Whisper（本機轉逐字稿，免費、不用金鑰）與中文模型（$WhisperModel）"
if (-not ($HaveHf -and $HaveFfmpeg)) {
  Skip '先裝好 HyperFrames 和 FFmpeg 才能裝 Whisper'
} elseif ($Check) {
  Skip 'Whisper 與模型在第一次轉逐字稿時下載（只檢查模式不下載）'
} elseif (Confirm-Step '要現在下載 Whisper 和中文模型並試跑一次嗎？（免費，約 500 MB；不下載的話，第一次轉逐字稿時才會下載）') {
  $tmp = Join-Path ([IO.Path]::GetTempPath()) ("video-kit-" + [Guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path $tmp | Out-Null
  & ffmpeg -loglevel error -f lavfi -i 'sine=frequency=440:duration=2' -ar 16000 -ac 1 (Join-Path $tmp 'test.wav')
  Push-Location $tmp
  Hf transcribe test.wav -m $WhisperModel -l zh --engine whisper --json *> (Join-Path $tmp 'log.txt')
  $code = $LASTEXITCODE
  Pop-Location
  if ($code -eq 0) { Ok 'Whisper 與中文模型就緒，試跑成功' } else { Bad "Whisper 試跑失敗：$((Get-Content (Join-Path $tmp 'log.txt') -Tail 2) -join ' ')" }
  Remove-Item -Recurse -Force $tmp
} else {
  Skip 'Whisper（第一次轉逐字稿時才下載）'
}

# ---------- HyperFrames 官方 skill ----------
Step 'HyperFrames 官方 skill'
$hfSkillA = Join-Path $env:USERPROFILE '.claude\skills\hyperframes'
$hfSkillB = Join-Path $env:USERPROFILE '.agents\skills\hyperframes'
if ((Test-Path $hfSkillA) -or (Test-Path $hfSkillB)) {
  Ok 'HyperFrames skill 已安裝（不動它）'
} elseif (-not $HaveHf) {
  Skip '先裝好 HyperFrames'
} elseif ($TestMode -or $Check) {
  Skip 'HyperFrames skill 還沒裝（這個模式不安裝）'
} elseif (Confirm-Step '要安裝 HyperFrames 官方 skill 嗎？（免費，從 heygen-com/hyperframes 下載）') {
  Hf skills update
  if ($LASTEXITCODE -eq 0) { Ok 'HyperFrames skill 安裝完成' } else { Bad "HyperFrames skill 安裝失敗（之後可跑 npx hyperframes@$HfVersion skills update）" }
} else {
  Skip 'HyperFrames 官方 skill'
}

# ---------- 本工具包的 skill ----------
Step '剪輯流程 skill'
$kitSkills = Get-ChildItem -Directory (Join-Path $RepoDir 'skills')
$skillRoots = @((Join-Path $TargetHome '.claude\skills'), (Join-Path $TargetHome '.agents\skills'))
if ($Check) {
  $present = $true
  foreach ($s in $kitSkills) {
    $dst = Join-Path $skillRoots[0] "$($s.Name)\SKILL.md"
    if (-not (Test-Path $dst)) { $present = $false; continue }
    $a = Get-FileHash (Join-Path $s.FullName 'SKILL.md')
    $b = Get-FileHash $dst
    if ($a.Hash -ne $b.Hash) { $present = $false }
  }
  if ($present) { Ok '剪輯流程 skill 已安裝，而且是最新版' } else { Bad '剪輯流程 skill 還沒裝，或不是這個版本' }
} else {
  try {
    foreach ($root in $skillRoots) {
      New-Item -ItemType Directory -Force -Path $root | Out-Null
      foreach ($s in $kitSkills) {
        $dst = Join-Path $root $s.Name
        if (Test-Path $dst) { Remove-Item -Recurse -Force $dst }
        Copy-Item -Recurse $s.FullName $dst
      }
    }
    Ok "已放到 $($skillRoots[0]) 與 $($skillRoots[1])"
  } catch {
    Bad "複製 skill 失敗：$($_.Exception.Message)"
  }
}

# ---------- Remotion 起手專案 ----------
Step 'Remotion 起手專案'
$pkg = Join-Path $ProjectDir 'package.json'
$remotionMod = Join-Path $ProjectDir 'node_modules\remotion'
if ($NoRemotion) {
  Skip 'Remotion（你加了 -NoRemotion）'
} elseif (-not $HaveNode) {
  Bad 'Remotion 需要 Node.js，先把 Node.js 裝好'
} elseif ((Test-Path $pkg) -and (Test-Path $remotionMod)) {
  Ok "Remotion 專案已存在：$ProjectDir（不覆蓋）"
} elseif ($Check) {
  Bad "Remotion 專案還沒建立：$ProjectDir"
} else {
  Write-Host '  Remotion 不是開源軟體，請先看授權：https://www.remotion.dev/docs/license'
  Write-Host '  - 個人，或 3 人以下的公司：免費'
  Write-Host '  - 其他情況要自己向 Remotion 購買公司授權'
  Write-Host '  不想用 Remotion 也可以，整套流程只用 HyperFrames 也能做完。'
  if (Confirm-Step "我看過授權了，要建立 Remotion 專案嗎？（放在 $ProjectDir，約 400 MB）") {
    if (-not (Test-Path $pkg)) {
      New-Item -ItemType Directory -Force -Path $ProjectDir | Out-Null
      Copy-Item -Recurse -Force (Join-Path $RepoDir 'starter\*') $ProjectDir
    }
    Push-Location $ProjectDir
    & npm.cmd install --no-fund --no-audit
    if ($LASTEXITCODE -eq 0) {
      Ok "Remotion 專案建立完成：$ProjectDir"
      & npx.cmd remotion browser ensure *> $null
      if ($LASTEXITCODE -eq 0) { Ok 'Remotion 算圖用 Chrome 就緒' } else { Bad 'Remotion 的 Chrome 沒準備好（第一次算圖時會再自動下載）' }
      & npx.cmd remotion still src/index.ts Short out/install-check.png --frame=45 *> $null
      if ($LASTEXITCODE -eq 0) { Ok "Remotion 試算一格成功（$ProjectDir\out\install-check.png）" } else { Bad 'Remotion 試算失敗（進專案資料夾跑 npx remotion still src/index.ts Short out/x.png 看錯誤）' }
      Write-Host '  Remotion 官方 skill 請在專案資料夾內自己跑一次：npx remotion skills add'
    } else {
      Bad "npm install 失敗（進 $ProjectDir 再跑一次 npm install 看錯誤）"
    }
    Pop-Location
  } else {
    Skip 'Remotion 起手專案'
  }
}

# ---------- ElevenLabs 配音金鑰（選配） ----------
Step 'ElevenLabs 配音金鑰（選配）'
$userKey = [Environment]::GetEnvironmentVariable('ELEVENLABS_API_KEY', 'User')
if ($env:ELEVENLABS_API_KEY -or $userKey) {
  Ok 'ElevenLabs 金鑰已設定（環境變數）'
} elseif ($Check -or $TestMode) {
  Skip 'ElevenLabs 金鑰還沒設定（只有配音會用到；之後可再跑一次這支腳本設定）'
} else {
  Write-Host '  配音用 ElevenLabs，要你自己的帳號：https://elevenlabs.io'
  Write-Host '  - 有免費額度，用完要付費（費用由 ElevenLabs 收）'
  Write-Host '  - 金鑰在 ElevenLabs 網站的個人設定 → API Keys 產生'
  Write-Host '  - 金鑰會存成你這個 Windows 帳號的環境變數，不會寫進專案檔案'
  Write-Host '  不配音可以跳過，剪輯和字幕都不需要它。'
  $ans = Read-Host '  要現在設定嗎？ [y/N]'
  if ($ans -match '^(y|yes)$') {
    $secure = Read-Host '  貼上金鑰後按 Enter（畫面不會顯示你貼的內容）' -AsSecureString
    $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    try {
      $plain = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
      if ($plain) {
        [Environment]::SetEnvironmentVariable('ELEVENLABS_API_KEY', $plain.Trim(), 'User')
        Ok 'ElevenLabs 金鑰已存成使用者環境變數（重開終端機與 Claude Code 後生效）'
      } else {
        Skip 'ElevenLabs 金鑰（沒有輸入內容）'
      }
    } finally {
      [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)
      $plain = $null
    }
  } else {
    Skip 'ElevenLabs 金鑰（之後要配音再跑一次這支腳本設定）'
  }
}

# ---------- 總結 ----------
Write-Host ''
Write-Host '================ 結果 ================'
$script:Results | ForEach-Object { Write-Host $_ }
Write-Host "通過 $($script:Pass)　失敗 $($script:Fail)　略過 $($script:Skip)"
Write-Host ''
if ($script:Fail -eq 0) {
  Write-Host '完成。重新開啟 Claude Code（或 Codex），然後說：「用 video-kit 幫我剪這支影片」。'
  exit 0
}
Write-Host '有項目沒過。照上面每一行後面的說明處理，再跑一次這支腳本即可（已完成的不會重做）。'
exit 1
