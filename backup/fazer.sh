#!/usr/bin/env bash
# Copia o banco inteiro (dados e estrutura) e criptografa. Usado pelo agendamento (workflow.yml) e pelo ensaio.
# Uso: BANCO_URL=postgresql://... ./fazer.sh certificado.pem pasta-de-saida
# Só o certificado (público) fica aqui. Para abrir a cópia é preciso a chave privada, que só o dono guarda.
set -euo pipefail
umask 077
certificado=$1 saida=$2
: "${BANCO_URL:?Falta BANCO_URL}"
export PGCLIENTENCODING=UTF8
mkdir -p "$saida"
nome="soleira-$(date -u +%Y-%m-%dT%H%MZ)"
aberto=$(mktemp -d)
trap 'rm -rf "$aberto"' EXIT

# Ficam de fora sessões abertas e registros de acesso do login: depois de restaurar, cada pessoa entra de novo
fora=()
for t in sessions refresh_tokens mfa_amr_claims mfa_challenges flow_state one_time_tokens audit_log_entries; do
  fora+=("--exclude-table-data=auth.$t")
done
pg_dump "$BANCO_URL" --format=custom --compress=9 --no-owner --lock-wait-timeout=60s \
  --schema=public --schema=auth --schema=supabase_migrations "${fora[@]}" --file="$aberto/banco.dump"

# Uma cópia que não traz as tabelas principais não é cópia: falha aqui, e a falha gera o alerta
pg_restore --list "$aberto/banco.dump" > "$aberto/lista.txt"
for t in "auth users" "auth identities" "public profissionais" "public pacientes" "public sessoes" \
  "public registros" "public registros_versoes" "public pagamentos" "public documentos" "public formularios"; do
  grep -q "TABLE DATA $t " "$aberto/lista.txt" || { echo "ERRO: a cópia saiu sem a tabela $t"; exit 1; }
done
# E uma cópia sem nenhuma conta quer dizer que a leitura foi barrada
contas=$(pg_restore --data-only --schema=auth --table=users --file=- "$aberto/banco.dump" | grep -c '@' || true)
[ "$contas" -gt 0 ] || { echo "ERRO: a cópia saiu sem nenhuma conta"; exit 1; }

openssl cms -encrypt -binary -stream -aes-256-gcm -outform DER -in "$aberto/banco.dump" -out "$saida/$nome.dump.cms" "$certificado"
(cd "$saida" && sha256sum "$nome.dump.cms" > "$nome.sha256")
echo "Cópia pronta: $nome.dump.cms ($(wc -c < "$saida/$nome.dump.cms") bytes)"
