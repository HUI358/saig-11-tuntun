# 豚豚互助 · 一键启动（交互式安全输入 API Key）
# 用法：在本目录打开 PowerShell，执行  .\启动.ps1
# 若执行被策略拦截，先运行： Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass

$env:SAIG_API_KEY = Read-Host "SAIG API Key" -MaskInput
if (-not $env:SAIG_API_KEY) {
    Write-Host "未输入 Key，将尝试使用同目录 api-key.txt（若存在）。" -ForegroundColor Yellow
}

Write-Host "启动本地 AI 代理服务（模型 kimi-k3.1-pro）..." -ForegroundColor Green
Write-Host "浏览器打开： http://localhost:8787" -ForegroundColor Green
node server.js
