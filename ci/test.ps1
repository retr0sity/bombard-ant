# Runs the same checks as GitHub on this computer
$root = Split-Path $PSScriptRoot
$failed = @()

node "$PSScriptRoot/check-repo.js"
if ($LASTEXITCODE -ne 0) { $failed += 'repository check' }

node --test "$root/tests/site.test.js"
if ($LASTEXITCODE -ne 0) { $failed += 'website tests' }

if (Get-Command python -ErrorAction SilentlyContinue) {
    Push-Location $root; python -m unittest discover tests; $code = $LASTEXITCODE; Pop-Location
    if ($code -ne 0) { $failed += 'python tests' }
}
else { Write-Host 'Python is not installed'; $failed += 'python tests' }

if ($failed) { Write-Host "FAILED: $($failed -join ', ')" -ForegroundColor Red; exit 1 }
Write-Host 'Everything passed' -ForegroundColor Green
