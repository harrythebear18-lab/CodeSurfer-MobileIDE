$src = "E:\CodeSurfer-MobileIDE\qwen-coder-apk\app\src\main\assets\models\qwen2.5-coder-7b.gguf"
$dstDir = "F:\CodeSurferMobileIDE\models\qwen2.5-coder-7b"

# Clean existing chunks
Get-ChildItem $dstDir -File | Remove-Item -Force

[long]$chunkSize = 3750000000L
[long]$totalSize = (Get-Item $src).Length
Write-Host "Model size: $totalSize bytes ($([math]::Round($totalSize / 1GB, 2)) GB)"

$fs = [System.IO.File]::OpenRead($src)
$buf = New-Object byte[] 8388608  # 8MB buffer

[long]$offset = 0
$chunkNum = 0

while ($offset -lt $totalSize) {
    [long]$remaining = $totalSize - $offset
    [long]$thisChunk = [math]::Min($chunkSize, $remaining)
    
    $chunkPath = Join-Path $dstDir "qwen2.5-coder-7b.gguf.part$chunkNum"
    Write-Host "Writing chunk $chunkNum ($thisChunk bytes)..."
    
    $out = [System.IO.File]::Create($chunkPath)
    [long]$written = 0
    
    while ($written -lt $thisChunk) {
        [long]$toRead = $thisChunk - $written
        if ($toRead -gt 8388608) { $toRead = 8388608 }
        $read = $fs.Read($buf, 0, [int]$toRead)
        if ($read -eq 0) { break }
        $out.Write($buf, 0, $read)
        $written += $read
    }
    
    $out.Flush()
    $out.Close()
    Write-Host "  Chunk $chunkNum done: $written bytes"
    
    $offset += $thisChunk
    $chunkNum++
}

$fs.Close()
Write-Host "Split complete: $chunkNum chunks"

# Write manifest
$manifest = @{
    modelName = "qwen2.5-coder-7b"
    originalFile = "qwen2.5-coder-7b.gguf"
    totalSize = $totalSize
    chunks = @()
    format = "gguf"
    quantization = "Q4_K_M"
}

for ($i = 0; $i -lt $chunkNum; $i++) {
    $chunkPath = Join-Path $dstDir "qwen2.5-coder-7b.gguf.part$i"
    $chunkSize = (Get-Item $chunkPath).Length
    $manifest.chunks += @{
        index = $i
        filename = "qwen2.5-coder-7b.gguf.part$i"
        size = $chunkSize
    }
}

$manifestPath = Join-Path $dstDir "manifest.json"
$manifest | ConvertTo-Json -Depth 5 | Out-File -FilePath $manifestPath -Encoding UTF8
Write-Host "Manifest written to $manifestPath"

# Verify
Write-Host "`nVerification:"
Get-ChildItem $dstDir | ForEach-Object {
    Write-Host "  $($_.Name): $($_.Length) bytes"
}
