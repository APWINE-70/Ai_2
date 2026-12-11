Write-Host "Starting NR Mart 2024 Static Dashboard on http://localhost:3000 ..."
python -m http.server 3000 --directory "$PSScriptRoot\..\web\out"
