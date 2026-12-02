# Isolated venv for qwen-asr[vllm]. Do NOT install into transub-engine/runtime.
param(
    [string]$VenvDir = "F:\Transub3\tmp\qwen3-vllm-bench\venv-vllm",
    [string]$Python = "C:\Users\86093\AppData\Local\Python\pythoncore-3.12-64\python.exe"
)

$ErrorActionPreference = "Stop"
Write-Host "Python: $Python"
Write-Host "Venv:   $VenvDir"

if (-not (Test-Path $Python)) {
    throw "Python 3.12 not found: $Python"
}

if (-not (Test-Path $VenvDir)) {
    & $Python -m venv $VenvDir
}

$pip = Join-Path $VenvDir "Scripts\pip.exe"
$py = Join-Path $VenvDir "Scripts\python.exe"

& $py -m pip install -U pip wheel
# Torch CUDA wheel first (match engine ~cu126 when possible).
& $pip install --index-url https://download.pytorch.org/whl/cu126 torch torchaudio
& $pip install "qwen-asr" soundfile numpy

Write-Host "Checking for a Windows vLLM binary wheel…"
& $pip install "vllm" --only-binary=:all:
if ($LASTEXITCODE -ne 0) {
    Write-Warning @"
No win_amd64 vLLM wheel on this Python/platform.
qwen-asr[vllm] pins a source tarball that is impractical to build on native Windows.
Install on Linux/WSL with CUDA, then:
  pip install 'qwen-asr[vllm]'
  python tools/bench-qwen3-vllm/run_vllm.py
"@
    exit 2
}

& $pip install "qwen-asr[vllm]"
Write-Host "Done. Run:"
Write-Host "  & '$py' F:\Transub3\tools\bench-qwen3-vllm\run_vllm.py"
