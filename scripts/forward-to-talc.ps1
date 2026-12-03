param(
  [Parameter(Mandatory=$true)][string]$ChatId,
  [string]$From = "User",
  [Parameter(Mandatory=$true)][string]$Text,
  [string]$Url = $(if ($env:TALC_URL) { $env:TALC_URL } else { "http://127.0.0.1:4789/incoming" })
)

$body = @{ chatId = $ChatId; from = $From; text = $Text } | ConvertTo-Json -Compress
Invoke-RestMethod -Method Post -Uri $Url -ContentType "application/json; charset=utf-8" -Body ([System.Text.Encoding]::UTF8.GetBytes($body)) | ConvertTo-Json -Compress
