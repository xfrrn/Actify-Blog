#requires -Version 7.2
# Run from the SEO workspace after . .\SEO.ps1. No administrative actions in Cloudflare.
[CmdletBinding()]
param(
    [ValidateSet('Status','Download','CheckKey','ExportKey','Drill')]
    [string]$Action='Status',
    [ValidatePattern('^\d{4}-\d{2}-\d{2}$')][string]$Day,
    [string]$OutputFile
)
$ErrorActionPreference='Stop'
$bucket='actify-vault-cc'
$root=(Resolve-Path -LiteralPath "$PSScriptRoot\..\..\..\..").ProviderPath
$base=(Resolve-Path -LiteralPath "$root\.local\actify-vault").ProviderPath
if (!$IsWindows -or (Get-Item -LiteralPath $base).Attributes.HasFlag([IO.FileAttributes]::ReparsePoint)) {
    throw 'Run only from a protected local Windows recovery folder.'
}
$allowedSids=@([System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value,'S-1-5-18')
$acl=Get-Acl -LiteralPath $base
if (!$acl.AreAccessRulesProtected -or @($acl.Access|Where-Object {
    $_.IdentityReference.Translate([System.Security.Principal.SecurityIdentifier]).Value -notin $allowedSids
}).Count) { throw 'Restrict the recovery folder to the current user and SYSTEM before proceeding.' }
$oldPath=$env:PATH
$oldNode=$env:NODE_PATH
$oldAccount=$env:CLOUDFLARE_ACCOUNT_ID

function Invoke-VaultRead {
    foreach ($attempt in 1..3) {
        $lines = & cf @args 2>$null
        if ($LASTEXITCODE -eq 0 -and $lines) {
            $body=$lines -join [char]10
            # The cf CLI can return a signed-out result after a transient connection failure.
            if ($args[0] -ne 'auth') { return $body }
            $identity=$body|ConvertFrom-Json
            if ($identity.authenticated -and $identity.accounts.Count -gt 0) { return $body }
        }
        Start-Sleep -Seconds $attempt
    }
    throw 'Cloudflare read failed. Verify connectivity and the cf account.'
}

function Invoke-LocalVaultKey {
    & node "$PSScriptRoot\keyring.cjs" @args
    if ($LASTEXITCODE -ne 0) { throw 'Vault key operation failed.' }
}

Push-Location -LiteralPath $base
try {
    $env:PATH="$base\windows\age;$env:PATH"
    $env:NODE_PATH="$root\.local\node_modules"
    if ($Action -eq 'CheckKey') { Invoke-LocalVaultKey check; return }
    if ($Action -eq 'ExportKey') {
        if (!$OutputFile -or ![IO.Path]::IsPathFullyQualified($OutputFile) -or $OutputFile -notlike '*.age' -or
            (Test-Path -LiteralPath $OutputFile) -or [IO.Path]::GetFullPath($OutputFile).StartsWith("$root\",[StringComparison]::OrdinalIgnoreCase)) {
            throw 'Provide a fresh absolute .age filename on your offline drive outside the workspace.'
        }
        Invoke-LocalVaultKey export $OutputFile
        return
    }
    $account=Invoke-VaultRead auth whoami | ConvertFrom-Json
    if (!$account.authenticated -or $account.accounts.Count -ne 1) { throw 'Verify the Cloudflare account.' }
    $env:CLOUDFLARE_ACCOUNT_ID=$account.accounts[0].id
    $zone=Invoke-VaultRead zones list --name actify.cc | ConvertFrom-Json
    if ($zone.result) { $zone=$zone.result }
    if ($zone[0].name -ne 'actify.cc' -or $zone[0].account.id -ne $env:CLOUDFLARE_ACCOUNT_ID) { throw 'Unexpected account.' }
    $listing=Invoke-VaultRead r2 objects list --bucket-name $bucket --prefix daily/ --per-page 200 | ConvertFrom-Json
    if ($listing.objects) { $listing=$listing.objects }
    $items=@($listing|Where-Object { $_.key -match '^daily/\d{4}-\d{2}-\d{2}\.age$' } | Sort-Object key -Descending)
    if (!$items.Count) { throw 'No recovery points.' }
    if ($Action -eq 'Status') {
        $lock=(Invoke-VaultRead r2 buckets locks get $bucket|ConvertFrom-Json).rules
        $ttl=(Invoke-VaultRead r2 buckets lifecycle get $bucket|ConvertFrom-Json).rules
        $public=(Invoke-VaultRead r2 buckets domains managed get $bucket|ConvertFrom-Json).enabled
        $custom=(Invoke-VaultRead r2 buckets domains custom list --bucket-name $bucket|ConvertFrom-Json).domains
        $newest=$items[0]
        $age=([datetimeoffset]::UtcNow-([datetimeoffset]$newest.last_modified)).TotalHours
        $locked=@($lock|Where-Object { $_.enabled -and !$_.prefix -and $_.condition.type -eq 'Age' -and $_.condition.maxAgeSeconds -ge 3024000 }).Count -gt 0
        $expiry=@($ttl|Where-Object { $_.enabled -and $_.conditions.prefix -eq 'daily/' -and $_.deleteObjectsTransition.condition.type -eq 'Age' -and $_.deleteObjectsTransition.condition.maxAge -eq 7776000 }).Count -eq 1
        $mediaLock=@($lock|Where-Object { $_.enabled -and $_.prefix -eq 'media/' -and $_.condition.type -eq 'Age' -and $_.condition.maxAgeSeconds -ge 5616000 }).Count -eq 1
        $mediaExpiry=@($ttl|Where-Object { $_.enabled -and $_.conditions.prefix -eq 'media/' -and $_.deleteObjectsTransition.condition.type -eq 'Age' -and $_.deleteObjectsTransition.condition.maxAge -eq 10368000 }).Count -eq 1
        $private=$public -eq $false -and !$custom.Count
        $packs=Invoke-VaultRead r2 objects list --bucket-name $bucket --prefix media/ --per-page 1000 | ConvertFrom-Json
        if ($packs.objects) { $packs=$packs.objects }
        $published=@($packs|Where-Object { $_.key -match '^media/\d{4}-\d\d-\d\d/[0-7]\.age$' })
        $mediaBytes=[long](($published|Measure-Object -Property size -Sum).Sum)
        $today=[datetimeoffset]::UtcNow.ToString('yyyy-MM-dd')
        $used=@($published|Where-Object key -like "media/$today/*").Count
        [pscustomobject]@{Bucket=$bucket; Latest=$newest.key; Points=$items.Count; DailyBytes=$newest.size; AgeHours=[math]::Round($age,1); Private=$private; Lock35d=$locked; Retention90d=$expiry; MediaLock65d=$mediaLock; MediaRetention120d=$mediaExpiry; StoredMediaPacks=$published.Count; MediaBytes=$mediaBytes; UsedSlotsToday=$used}
        if ($used -ge 6 -or $published.Count -ge 950) { Write-Warning 'Check incremental media capacity and the last daily recovery point.' }
        if (!$private -or !$locked -or !$expiry -or !$mediaLock -or !$mediaExpiry -or $age -gt 30 -or !$newest.size) { throw 'Check retention, public access or backup freshness.' }
        if ($newest.size -gt 24MB) { Write-Warning 'Daily database and source archive exceeds 75% of the 32 MiB limit.' }
        return
    }
    if (!$Day) { throw 'Choose a trusted UTC date with -Day yyyy-MM-dd. Do not use a post-incident snapshot.' }
    $item=@($items|Where-Object key -eq "daily/$Day.age")
    if ($item.Count -ne 1 -or $item[0].size -gt 32MB) { throw 'Missing or oversized backup.' }
    $file="$base\$Day.age"
    $download=& node "$PSScriptRoot\download.cjs" $Day $item[0].size
    if ($LASTEXITCODE -ne 0) { throw 'Backup download or verification failed.' }
    $download | ConvertFrom-Json
    if ($Action -eq 'Download') { return }
    $id='restore-'+[guid]::NewGuid().ToString('N')
    $target=Join-Path $base $id
    if (Test-Path -LiteralPath $target) { throw 'Unexpected directory.' }
    try {
        Invoke-LocalVaultKey open $file $target
        $bin="$root\.local\actify-preview\node_modules\@embedded-postgres\windows-x64\native\bin"
        $restore="$root\.local\actify-preview\pg-tools\pg_restore.exe"
        & node "$PSScriptRoot\drill.cjs" $target $bin $restore
        if ($LASTEXITCODE -ne 0) { throw 'Drill failed.' }
    } finally {
        if (Test-Path -LiteralPath $target) {
            $resolved=(Resolve-Path -LiteralPath $target).ProviderPath
            if ($resolved -cne "$base\$id" -or $id -notmatch '^restore-[0-9a-f]{32}$' -or
                (Get-Item -LiteralPath $resolved).Attributes.HasFlag([IO.FileAttributes]::ReparsePoint) -or
                (Test-Path -LiteralPath "$resolved\drill\cluster\postmaster.pid") -or
                (Get-ChildItem -LiteralPath $resolved -Recurse -Attributes ReparsePoint).Count) {
                throw 'Check isolated drill directory before manual cleanup.'
            }
            Remove-Item -LiteralPath $resolved -Recurse
        }
    }
} finally {
    $env:PATH=$oldPath
    $env:NODE_PATH=$oldNode
    $env:CLOUDFLARE_ACCOUNT_ID=$oldAccount
    Pop-Location
}
