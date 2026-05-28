# 婴儿护理助手 — 首次上传到 GitHub
# 用法（PowerShell）：
#   cd C:\Users\hp\baby-care-assistant
#   .\scripts\push-to-github.ps1 -GitHubUser "你的用户名" -RepoName "baby-care-assistant"

param(
  [Parameter(Mandatory = $true)]
  [string]$GitHubUser,
  [string]$RepoName = "baby-care-assistant",
  [string]$CommitMessage = "Initial commit: 婴儿护理助手微信小程序（云开发）"
)

$ErrorActionPreference = "Stop"
$root = (Resolve-Path "$PSScriptRoot\..").Path

function Find-Git {
  $candidates = @(
    "git",
    "$env:ProgramFiles\Git\cmd\git.exe",
    "${env:ProgramFiles(x86)}\Git\cmd\git.exe"
  )
  foreach ($c in $candidates) {
    if ($c -eq "git") {
      $cmd = Get-Command git -ErrorAction SilentlyContinue
      if ($cmd) { return $cmd.Source }
    } elseif (Test-Path $c) { return $c }
  }
  return $null
}

$git = Find-Git
if (-not $git) {
  Write-Host "未找到 Git。请先安装：https://git-scm.com/download/win" -ForegroundColor Red
  Write-Host "安装时勾选 Add Git to PATH，安装后关闭并重新打开 PowerShell。"
  exit 1
}

Write-Host "使用 Git: $git" -ForegroundColor Cyan
Set-Location $root

if (-not (Test-Path ".git")) {
  & $git init
  & $git branch -M main
}

& $git add -A
$status = & $git status --porcelain
if (-not $status) {
  Write-Host "没有需要提交的更改。" -ForegroundColor Yellow
} else {
  & $git commit -m $CommitMessage
}

$remoteUrl = "https://github.com/$GitHubUser/$RepoName.git"
$remotes = & $git remote 2>$null
if ($remotes -notcontains "origin") {
  & $git remote add origin $remoteUrl
} else {
  & $git remote set-url origin $remoteUrl
}

Write-Host ""
Write-Host "下一步（在 GitHub 网页上先新建空仓库 $RepoName，不要勾选 README）：" -ForegroundColor Green
Write-Host "  https://github.com/new" -ForegroundColor Green
Write-Host ""
Write-Host "创建仓库后执行：" -ForegroundColor Green
  Write-Host "  cd $root" -ForegroundColor Gray
  Write-Host "  & `"$git`" push -u origin main" -ForegroundColor White
Write-Host ""

$gh = Get-Command gh -ErrorAction SilentlyContinue
if ($gh) {
  Write-Host "检测到 GitHub CLI，尝试自动创建仓库并推送..." -ForegroundColor Cyan
  gh repo create $RepoName --public --source . --remote origin --push 2>$null
  if ($LASTEXITCODE -eq 0) {
    Write-Host "完成: https://github.com/$GitHubUser/$RepoName" -ForegroundColor Green
    exit 0
  }
  Write-Host "gh 创建失败，请手动在网页创建仓库后执行 push。" -ForegroundColor Yellow
}

exit 0
