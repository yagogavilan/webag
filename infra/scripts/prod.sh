#!/bin/sh
# Atalho do docker compose de produção (usa sempre o .env da raiz e o infra/docker-compose.prod.yml;
# os caminhos dentro do compose são relativos à pasta infra/).
# Exemplos (na raiz do repositório):
#   sh infra/scripts/prod.sh up -d --build     # sobe/atualiza tudo
#   sh infra/scripts/prod.sh ps                # estado dos serviços
#   sh infra/scripts/prod.sh logs -f api       # logs da API
# Só para o smoke (infra/scripts/smoke-prod-compose.sh): WEBAG_ENV_FILE aponta outro arquivo de ambiente e WEBAG_COMPOSE_OVERRIDE
# acrescenta composes por cima (separados por ":"). No servidor não defina nenhuma das duas.
set -eu
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
ENV_FILE=${WEBAG_ENV_FILE:-$ROOT/.env}
[ -f "$ENV_FILE" ] || { echo "Falta o .env na raiz. Rode primeiro: sh infra/scripts/gen-secrets.sh" >&2; exit 1; }
if [ -n "${WEBAG_COMPOSE_OVERRIDE:-}" ]; then
  # Os `-f` extras vêm ANTES do comando: acrescenta no fim e depois gira os argumentos originais para depois deles.
  n=$#
  old_ifs=$IFS
  IFS=:
  for file in $WEBAG_COMPOSE_OVERRIDE; do set -- "$@" -f "$file"; done
  IFS=$old_ifs
  while [ "$n" -gt 0 ]; do
    set -- "$@" "$1"
    shift
    n=$((n - 1))
  done
fi
exec docker compose --env-file "$ENV_FILE" -f "$ROOT/infra/docker-compose.prod.yml" "$@"
