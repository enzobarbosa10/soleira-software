# Cria a chave do backup. Só substitui a atual depois de provar que a nova abre com a senha digitada.
param([string]$Pasta = $PSScriptRoot, [securestring]$Senha, [securestring]$Repetida)
$openssl = "C:\Program Files\Git\ucrt64\bin\openssl.exe"
function Get-Texto($s) { (New-Object Net.NetworkCredential('', $s)).Password }
while ($true) {
  if (-not $Senha) { $Senha = Read-Host "Senha nova para a chave" -AsSecureString }
  if (-not $Repetida) { $Repetida = Read-Host "Repita a senha" -AsSecureString }
  $a = Get-Texto $Senha; $b = Get-Texto $Repetida
  $Senha = $null; $Repetida = $null
  if ($a -cne $b) { Write-Host "As duas senhas não são iguais. Tente de novo." -ForegroundColor Yellow }
  elseif ($a -cnotmatch '^[\x21-\x7E]{12,}$') { Write-Host "Use 12 caracteres ou mais, sem acento e sem espaço. Tente de novo." -ForegroundColor Yellow }
  else { break }
}
$chave = "$Pasta\nova-chave.pem"; $cert = "$Pasta\novo-certificado.pem"
try {
  $env:SENHA_CHAVE = $a
  Write-Host "Criando a chave, leva alguns segundos..."
  $eap = $ErrorActionPreference; $ErrorActionPreference = "SilentlyContinue"
  & $openssl req -x509 -newkey rsa:4096 -keyout $chave -out $cert -days 36500 -subj "/CN=soleira-backup" -passout env:SENHA_CHAVE 2>$null
  $criou = $LASTEXITCODE -eq 0
  $daChave = (& $openssl pkey -in $chave -passin env:SENHA_CHAVE -pubout 2>$null) -join ""
  $abriu = $LASTEXITCODE -eq 0
  $doCert = (& $openssl x509 -in $cert -noout -pubkey 2>$null) -join ""
  $ErrorActionPreference = $eap
  if (-not ($criou -and $abriu -and $daChave -and $daChave -eq $doCert)) { Write-Host "NÃO DEU CERTO: a chave não foi criada. Nada foi trocado." -ForegroundColor Red; exit 1 }
  # Uma chave anterior que não esteja vazia pode abrir cópias antigas: guarda em vez de apagar
  $atual = "$Pasta\chave-privada.pem"
  if ((Test-Path $atual) -and (Get-Item $atual).Length -gt 0) { Move-Item $atual "$Pasta\chave-antiga-$(Get-Date -Format yyyyMMdd-HHmmss).pem" }
  Move-Item -Force $chave $atual
  Move-Item -Force $cert "$Pasta\certificado.pem"
  Write-Host "CHAVE CRIADA, e a senha abre. Guarde a senha e o arquivo $atual fora deste computador." -ForegroundColor Green
} finally {
  Remove-Item Env:\SENHA_CHAVE -ErrorAction SilentlyContinue
  Remove-Item $chave, $cert -ErrorAction SilentlyContinue
}
