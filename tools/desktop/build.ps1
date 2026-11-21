param([string] $Output, [string[]] $ExtraSources = @())

$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
if (!$Output) { $Output = Join-Path $repo '会拾管理员.exe' }
$version = '1.0.3537.50'
$sha256 = '5EA526BBD728ADDA0DA4D31219267E96460494A427E4894C4E09D9F320F4B9AA'
$runtime = Join-Path $env:TEMP 'huishi-webview2-build'
$package = Join-Path $runtime 'webview2.nupkg'
New-Item -ItemType Directory -Force -Path $runtime | Out-Null
if (!(Test-Path -LiteralPath $package)) {
    Invoke-WebRequest "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$version/microsoft.web.webview2.$version.nupkg" -OutFile $package
}
if ((Get-FileHash -LiteralPath $package -Algorithm SHA256).Hash -ne $sha256) {
    throw 'WebView2 package checksum mismatch.'
}
Add-Type -AssemblyName System.IO.Compression.FileSystem
[IO.Compression.ZipFile]::ExtractToDirectory($package, $runtime, $true)
$framework = Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319'
$core = Join-Path $runtime 'lib/net462/Microsoft.Web.WebView2.Core.dll'
$forms = Join-Path $runtime 'lib/net462/Microsoft.Web.WebView2.WinForms.dll'
$loader = Join-Path $runtime 'runtimes/win-x64/native/WebView2Loader.dll'
$license = Join-Path $runtime 'LICENSE.txt'

& (Join-Path $framework 'csc.exe') /nologo /target:winexe /platform:x64 /optimize+ "/out:$Output" `
    /reference:System.Windows.Forms.dll /reference:System.Drawing.dll /reference:System.Web.Extensions.dll `
    "/reference:$core" "/reference:$forms" `
    "/resource:$core,Microsoft.Web.WebView2.Core.dll" "/resource:$forms,Microsoft.Web.WebView2.WinForms.dll" `
    "/resource:$loader,WebView2Loader.dll" "/resource:$license,WebView2.LICENSE.txt" `
    (Join-Path $PSScriptRoot 'AdminWindow.cs') @ExtraSources
if ($LASTEXITCODE -ne 0) { throw 'Desktop tool compilation failed.' }
Get-Item -LiteralPath $Output | Select-Object FullName,Length
