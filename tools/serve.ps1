# Gathering Winds: a tiny local web server, so the game runs in your own browser.
# Browsers do not let a page opened straight from disk (file://) load its map, photos, birds and
# sounds; served from http://localhost they load normally. It serves the built game (dist\) and
# its data (public\), opens the browser, and stops when this window is closed.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$dirs = @((Join-Path $root 'public'), (Join-Path $root 'dist'))   # data from public\ first, the built page from dist\
$types = @{ '.html'='text/html; charset=utf-8'; '.js'='text/javascript'; '.css'='text/css'; '.json'='application/json';
  '.png'='image/png'; '.jpg'='image/jpeg'; '.jpeg'='image/jpeg'; '.webp'='image/webp'; '.svg'='image/svg+xml';
  '.mp3'='audio/mpeg'; '.ogg'='audio/ogg'; '.webm'='audio/webm'; '.wav'='audio/wav'; '.flac'='audio/flac'; '.glb'='model/gltf-binary'; '.bin'='application/octet-stream'; '.wasm'='application/wasm'; '.woff2'='font/woff2'; '.txt'='text/plain; charset=utf-8'; '.map'='application/json' }
$listener = $null
foreach ($port in 8123..8133) {
  try { $l = New-Object System.Net.HttpListener; $l.Prefixes.Add("http://localhost:$port/"); $l.Start(); $listener = $l; break } catch { }
}
if (-not $listener) { Write-Host 'Could not open a local port (8123-8133).'; Read-Host 'Press Enter to close'; exit 1 }
$url = $listener.Prefixes | Select-Object -First 1
Write-Host ''
Write-Host "  Gathering Winds is running at $url"
Write-Host '  Keep this window open while you play. Close it to stop.'
Write-Host ''
Start-Process $url
while ($listener.IsListening) {
  try {
    $ctx = $listener.GetContext()
    $path = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath)
    if ($path -eq '/' -or $path -eq '') { $path = '/index.html' }
    $rel = $path.TrimStart('/').Replace('/', [IO.Path]::DirectorySeparatorChar)
    $file = $null
    foreach ($d in $dirs) {
      $f = [IO.Path]::GetFullPath((Join-Path $d $rel))
      if ($f.StartsWith($d) -and (Test-Path -LiteralPath $f -PathType Leaf)) { $file = $f; break }
    }
    $res = $ctx.Response
    if ($file) {
      $ext = [IO.Path]::GetExtension($file).ToLower()
      $res.ContentType = if ($types.ContainsKey($ext)) { $types[$ext] } else { 'application/octet-stream' }
      $fs = [IO.File]::OpenRead($file)
      $res.AddHeader('Cache-Control', 'no-cache')   # always the latest game after an update
      $res.ContentLength64 = $fs.Length
      try { $fs.CopyTo($res.OutputStream) } finally { $fs.Close() }
    } else { $res.StatusCode = 404 }
    $res.OutputStream.Close()
  } catch { try { $ctx.Response.Abort() } catch { } }
}
