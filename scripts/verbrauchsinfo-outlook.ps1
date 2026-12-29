<#
.SYNOPSIS
Legt die E-Mails eines Monatslaufs (pnpm verbrauchsinfo) im klassischen
Outlook als Entwürfe an oder versendet sie.

.DESCRIPTION
Je Mieter eine eigene E-Mail mit seinen Werten, nie CC oder BCC. Ohne -Senden
entstehen nur Entwürfe. Jeder Schritt steht im Versandprotokoll neben der
Versandliste; was dort als gesendet oder unklar steht, wird nicht erneut
verschickt. Siehe docs/VERBRAUCHSINFO-MONATSLAUF.md.

.EXAMPLE
.\scripts\verbrauchsinfo-outlook.ps1 -Versandliste C:\Lauf\versandliste.json -NurPruefen

.EXAMPLE
.\scripts\verbrauchsinfo-outlook.ps1 -Versandliste C:\Lauf\versandliste.json -Konto (Absenderadresse)
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$Versandliste,
    # SMTP-Adresse des Outlook-Kontos, aus dem verschickt wird.
    [string]$Konto,
    # Verschickt vorhandene Entwürfe bzw. neue E-Mails.
    [switch]$Senden,
    # Alle E-Mails gehen nur an diese Adresse; eigenes Protokoll.
    [string]$Testempfaenger,
    # Nur Liste, Anhänge und Protokoll prüfen; Outlook wird nicht geöffnet.
    [switch]$NurPruefen
)
Set-StrictMode -Version 2
$ErrorActionPreference = 'Stop'

$listPath = (Resolve-Path -LiteralPath $Versandliste).ProviderPath
$folder = Split-Path -Parent $listPath
$list = [IO.File]::ReadAllText($listPath) | ConvertFrom-Json
if ($list.version -ne 1) { throw 'Unbekannte Version der Versandliste.' }
$entries = @($list.eintraege)
$test = [bool]$Testempfaenger

$logName = if ($test) { 'versandprotokoll_test.json' } else { 'versandprotokoll.json' }
$logPath = Join-Path $folder $logName
$log = [ordered]@{}
if (Test-Path -LiteralPath $logPath) {
    $old = [IO.File]::ReadAllText($logPath) | ConvertFrom-Json
    if ($old.monat -ne $list.monat -or $old.objekt -ne $list.objekt) {
        throw 'Vorhandenes Protokoll gehört zu einem anderen Lauf.'
    }
    foreach ($e in @($old.eintraege)) { $log[$e.schluessel] = $e }
}

function Save-Log {
    $content = [ordered]@{
        version   = 1
        monat     = $list.monat
        objekt    = $list.objekt
        test      = $test
        eintraege = @($log.Values)
    } | ConvertTo-Json -Depth 5
    # Erst vollständig schreiben, dann ersetzen: kein halbes Protokoll.
    $temp = "$logPath.neu"
    [IO.File]::WriteAllText($temp, $content, (New-Object Text.UTF8Encoding $false))
    Move-Item -LiteralPath $temp -Destination $logPath -Force
}

function Set-LogStatus($entry, [string]$status, [string]$entryId) {
    $log[$entry.schluessel] = [pscustomobject]@{
        schluessel      = $entry.schluessel
        mietverhaeltnis = $entry.mietverhaeltnis
        status          = $status
        zeit            = (Get-Date).ToString('yyyy-MM-ddTHH:mm:ss')
        entwurf         = $entryId
    }
    Save-Log
}

# Alles prüfen, bevor die erste E-Mail entsteht.
$seen = @{}
foreach ($entry in $entries) {
    if ($seen.ContainsKey($entry.schluessel)) { throw "Mieter doppelt in der Versandliste: $($entry.betreff)" }
    $seen[$entry.schluessel] = $true
    if (@($entry.empfaenger).Count -eq 0) { throw "Empfänger fehlt: $($entry.betreff)" }
    if (-not $entry.html) { throw "Inhalt fehlt: $($entry.betreff)" }
    if (-not $entry.pdf) { continue }
    if ($entry.pdf -ne [IO.Path]::GetFileName($entry.pdf)) { throw "Unzulässiger Dateiname: $($entry.pdf)" }
    $file = Join-Path $folder $entry.pdf
    if (-not (Test-Path -LiteralPath $file)) { throw "PDF fehlt: $($entry.pdf)" }
    if ((Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash -ne $entry.sha256) {
        throw "PDF wurde nach dem Lauf verändert: $($entry.pdf)"
    }
}
Write-Output "Versandliste $($list.monat): $($entries.Count) E-Mails, Inhalt und Anhänge vollständig."
if ($NurPruefen) {
    foreach ($group in @($log.Values | Group-Object status)) { Write-Output "  Protokoll $($group.Name): $($group.Count)" }
    return
}
if (-not $Konto) { throw 'Bitte -Konto (Absenderadresse) angeben.' }

$outlook = New-Object -ComObject Outlook.Application
$session = $outlook.GetNamespace('MAPI')
$account = $null
foreach ($a in $session.Accounts) { if ($a.SmtpAddress -eq $Konto) { $account = $a } }
if ($null -eq $account) { throw "Konto $Konto ist in Outlook nicht eingerichtet." }
$drafts = $account.DeliveryStore.GetDefaultFolder(16)

function New-Draft($entry) {
    $mail = $outlook.CreateItem(0)
    $mail.SendUsingAccount = $account
    $mail.To = if ($test) { $Testempfaenger } else { @($entry.empfaenger) -join '; ' }
    $mail.Subject = if ($test) { "[TEST] $($entry.betreff)" } else { $entry.betreff }
    $mail.HTMLBody = $entry.html
    if ($entry.pdf) { [void]$mail.Attachments.Add((Join-Path $folder $entry.pdf)) }
    $mail.Save()
    # Ohne Verschieben landet der Entwurf im Postfach des Standardkontos.
    if ($mail.Parent.EntryID -ne $drafts.EntryID) { return $mail.Move($drafts) }
    return $mail
}

function Get-Draft([string]$entryId) {
    if (-not $entryId) { return $null }
    try { $mail = $session.GetItemFromID($entryId) } catch { return $null }
    if ($mail.Sent -or $mail.Parent.EntryID -ne $drafts.EntryID) { return $null }
    return $mail
}

$count = @{ entwurf = 0; gesendet = 0; uebersprungen = 0; unklar = 0 }
foreach ($entry in $entries) {
    $known = if ($log.Contains($entry.schluessel)) { $log[$entry.schluessel] } else { $null }
    if ($known -and $known.status -eq 'gesendet') { $count.uebersprungen++; continue }
    # Abbruch während des Sendens: niemals automatisch wiederholen.
    if ($known -and $known.status -ne 'entwurf') { $count.unklar++; continue }

    $mail = $null
    if ($known) {
        $mail = Get-Draft $known.entwurf
        # Entwurf verschwunden: von Hand gesendet oder gelöscht.
        if ($null -eq $mail) { Set-LogStatus $entry 'unklar' ''; $count.unklar++; continue }
        if (-not $Senden) { $count.uebersprungen++; continue }
    }
    else {
        $mail = New-Draft $entry
        Set-LogStatus $entry 'entwurf' $mail.EntryID
        if (-not $Senden) { $count.entwurf++; continue }
    }
    $mail.SendUsingAccount = $account
    Set-LogStatus $entry 'sendet' ''
    $mail.Send()
    Set-LogStatus $entry 'gesendet' ''
    $count.gesendet++
}
Write-Output "Entwürfe neu: $($count.entwurf), gesendet: $($count.gesendet), schon erledigt: $($count.uebersprungen), unklar: $($count.unklar)"
Write-Output "Protokoll: $logPath"
if ($count.unklar -gt 0) {
    Write-Warning 'Unklare Einträge bitte im Ordner Gesendet prüfen; sie werden nicht automatisch wiederholt.'
}
