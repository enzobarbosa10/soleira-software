#!/usr/bin/env bash
# Prova que a cópia mais recente da pasta teste abre com a chave privada. Mostra só totais e apaga o arquivo aberto no fim.
# Uso: testar.sh [copia.dump.cms chave-privada.pem]
set -euo pipefail
umask 077
export PATH="/c/Program Files/PostgreSQL/18/bin:$PATH" PGCLIENTENCODING=UTF8
aqui=$(cd "$(dirname "$0")" && pwd)
copia=${1:-$(ls -t "$aqui"/teste/*.cms | head -1)} chave=${2:-$aqui/chave-privada.pem}
aberto=$(mktemp -d "$aqui/aberto.XXXXXX")
trap 'rm -rf "$aberto"' EXIT
senha=(); if [ -n "${SENHA_CHAVE:-}" ]; then senha=(-passin env:SENHA_CHAVE); else echo "Digite a senha da chave do backup (ela não aparece):"; fi
openssl cms -decrypt -binary -inform DER -in "$copia" -inkey "$chave" "${senha[@]}" -out "$aberto/banco.dump"
{
  echo "ABRIU: $(basename "$copia")"
  echo "Tabelas com dados na cópia: $(pg_restore --list "$aberto/banco.dump" | grep -c 'TABLE DATA')"
  for t in auth.users public.profissionais public.pacientes public.sessoes public.registros; do
    n=$(pg_restore --data-only --schema="${t%.*}" --table="${t#*.}" --file=- "$aberto/banco.dump" | awk '/^COPY /{d=1;next} /^\\\.$/{d=0} d{n++} END{print n+0}')
    echo "$t: $n linhas"
  done
} | tee "$aqui/resultado.txt"
