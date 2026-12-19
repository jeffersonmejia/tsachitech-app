param([switch]$Mapillary,[int]$MaxImages=500)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
New-Item -ItemType Directory -Force fotos | Out-Null
function Save-Image($Url,$Path) {
    if (Test-Path $Path) { return }
    $tmp = "$Path.part"
    try {
        $r = Invoke-WebRequest -Uri $Url -OutFile $tmp -PassThru -TimeoutSec 35
        if ([string]$r.Headers['Content-Type'] -notmatch 'image/') { throw 'Respuesta no es una imagen' }
        Move-Item $tmp $Path -Force
        Write-Host "OK $Path"
    } catch { Remove-Item $tmp -ErrorAction SilentlyContinue; Write-Warning "$Path : $_" }
}
Import-Csv ./imagenes.csv | ForEach-Object { Save-Image $_.url (Join-Path fotos $_.archivo) }
if ($Mapillary) {
    if (-not $env:MAPILLARY_TOKEN) { throw 'Configure MAPILLARY_TOKEN con su token de desarrollador.' }
    $headers = @{ Authorization = "OAuth $env:MAPILLARY_TOKEN" }
    $fields = 'id,computed_geometry,captured_at,compass_angle,thumb_2048_url,creator'
    $url = "https://graph.mapillary.com/images?bbox=-79.171,-0.261,-79.161,-0.251&fields=$fields&limit=100"
    New-Item -ItemType Directory -Force fotos/mapillary | Out-Null
    $metadata = [System.Collections.Generic.List[object]]::new()
    while ($url -and $metadata.Count -lt $MaxImages) {
        $response = Invoke-RestMethod -Uri $url -Headers $headers -TimeoutSec 40
        foreach ($item in $response.data) {
            if ($metadata.Count -ge $MaxImages) { break }
            if (-not $item.thumb_2048_url) { continue }
            $path = "fotos/mapillary/$($item.id).jpg"
            Save-Image $item.thumb_2048_url $path
            if (Test-Path $path) { $metadata.Add($item) }
        }
        $url = $response.paging.next
    }
    ConvertTo-Json -InputObject @($metadata.ToArray()) -Depth 12 | Set-Content -Encoding utf8 mapillary_metadata.json
    Write-Host "Mapillary: $($metadata.Count) fotos guardadas; verificar cobertura y licencia."
}
