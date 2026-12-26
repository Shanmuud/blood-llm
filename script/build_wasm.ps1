# Windows twin of build_wasm.sh. Same steps, same order.
$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
$env:PATH = "$HOME\.blood\bin;C:\Program Files\LLVM\bin;$env:PATH"
New-Item -ItemType Directory -Force eng\out, web\wasm | Out-Null
function Invoke-Blood { & blood @args; if ($LASTEXITCODE -ne 0) { throw "blood $args failed" } }
$w = '--target', 'wasm32-unknown-unknown', '--emit', 'cdylib', '--release', '--lto', 'thin', '--opt', '3'
Push-Location eng
try {
    Invoke-Blood pkg fetch
    Invoke-Blood build bl @w -o out/onebitliar_simd.wasm
    $env:BLOOD_CPU = '-mno-simd128'
    Invoke-Blood build bl @w -o out/onebitliar_scalar.wasm
} finally { Remove-Item Env:BLOOD_CPU -ErrorAction SilentlyContinue; Pop-Location }
Copy-Item eng\out\onebitliar_simd.wasm, eng\out\onebitliar_scalar.wasm web\wasm\
node script/make_manifest.mjs
if ($LASTEXITCODE -ne 0) { throw 'make_manifest failed' }
