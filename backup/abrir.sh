#!/usr/bin/env bash
# Descriptografa uma cópia. Uso: ./abrir.sh copia.dump.cms chave-privada.pem banco.dump
# O arquivo de saída tem prontuários legíveis: apague assim que terminar.
set -euo pipefail
umask 077
openssl cms -decrypt -binary -inform DER -in "$1" -inkey "$2" -out "$3"
pg_restore --list "$3" > /dev/null
echo "Cópia aberta e legível: $3"
