param([ValidateSet('install', 'dev', 'build', 'start', 'test')][string]$Task = 'start')
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path $PSScriptRoot -Parent
$nodeCommand = Get-Command node -ErrorAction SilentlyContinue
$runtimeRoot = Join-Path $env:USERPROFILE '.cache/codex-runtimes/codex-primary-runtime/dependencies'
$nodeBinary = if ($nodeCommand) { $nodeCommand.Source } else { Join-Path $runtimeRoot 'node/bin/node.exe' }
if (-not (Test-Path -LiteralPath $nodeBinary)) { throw 'Install Node.js 24 or later, then retry.' }
$env:PATH = (Split-Path $nodeBinary -Parent) + [IO.Path]::PathSeparator + $env:PATH
Push-Location $projectRoot
try {
  if ($Task -eq 'install') {
    $pnpmBinary = Join-Path $runtimeRoot 'bin/fallback/pnpm.cmd'
    if (Test-Path -LiteralPath $pnpmBinary) { & $pnpmBinary install --frozen-lockfile }
    else { npm install }
  } elseif ($Task -eq 'test') { & $nodeBinary --test 'tests/*.test.js' }
  elseif ($Task -eq 'build') { & $nodeBinary node_modules/vite/bin/vite.js build }
  else {
    & $nodeBinary scripts/setup-env.js
    if ($Task -eq 'dev') { & $nodeBinary node_modules/concurrently/dist/bin/concurrently.js -k 'node --watch server/index.js' 'node node_modules/vite/bin/vite.js --host 127.0.0.1' }
    else { & $nodeBinary server/index.js }
  }
  if ($LASTEXITCODE -ne 0) { throw "Task failed with exit code $LASTEXITCODE" }
} finally { Pop-Location }
