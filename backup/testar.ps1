# Prova que a cópia da pasta teste abre com a sua chave. Mostra só totais.
param([securestring]$Senha, [string[]]$Arquivos = @())
if (-not $Senha) { $Senha = Read-Host "Senha da chave do backup" -AsSecureString }
try {
  $env:SENHA_CHAVE = (New-Object Net.NetworkCredential('', $Senha)).Password
  & "C:\Program Files\Git\bin\bash.exe" --login "$PSScriptRoot\testar.sh" @Arquivos
  if ($LASTEXITCODE -ne 0) { Write-Host "NÃO ABRIU." -ForegroundColor Red; exit 1 }
} finally { Remove-Item Env:\SENHA_CHAVE -ErrorAction SilentlyContinue }
