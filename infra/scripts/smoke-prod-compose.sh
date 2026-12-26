#!/bin/sh
# Smoke da composição de PRODUÇÃO (BUG-051, 052, 053): sobe o mesmo compose, pelos mesmos scripts do guia (gen-secrets, prod.sh,
# init-tls.sh, seed), com domínios *.webag.test, certificado de uma CA de teste, e-mail no Mailpit e sem provedor de pagamento.
# Confere: todos os serviços no ar, upload com variantes (banner e foto de produto), PUT/DELETE recusados de fora, exclusão de
# arquivos na exclusão de conta (LGPD), 200 depois de recriar API e web 2 vezes e nginx de pé depois de religar tudo.
#
# Uso (na raiz): sh infra/scripts/smoke-prod-compose.sh
# Precisa de Docker com Compose 2.24+ e openssl. Não lê o .env da raiz e não usa segredo real. NÃO rode no servidor de produção
# (usa a mesma faixa de rede 172.30.0.0/24; o compose recusa subir se ela estiver em uso).
# SMOKE_KEEP=1 deixa a pilha no ar para investigar; SMOKE_EXTRA_OVERRIDE=<arquivo> acrescenta um compose (ex.: proxy de saída).
set -eu
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
TMP=$(mktemp -d)
export COMPOSE_PROJECT_NAME="webag-smoke-$$"
export WEBAG_ENV_FILE="$TMP/smoke.env"
export WEBAG_COMPOSE_OVERRIDE="$TMP/override.yml${SMOKE_EXTRA_OVERRIDE:+:$SMOKE_EXTRA_OVERRIDE}"
NETWORK="${COMPOSE_PROJECT_NAME}_webag"
P="sh $ROOT/infra/scripts/prod.sh"
NODE_IMAGE=node:24-alpine

cleanup() {
  status=$?
  if [ "$status" -ne 0 ] && [ -f "$WEBAG_ENV_FILE" ]; then
    echo "--- falhou; últimas linhas dos logs ---" >&2
    $P logs --tail 40 nginx api web storage storage-init migrate >&2 || true
  fi
  if [ "${SMOKE_KEEP:-0}" = 1 ]; then
    echo "SMOKE_KEEP=1: projeto $COMPOSE_PROJECT_NAME no ar; arquivos em $TMP" >&2
  else
    # Só o projeto descartável deste smoke (nome com o PID): contêineres, rede e volumes dele.
    [ -f "$WEBAG_ENV_FILE" ] && $P --profile tools --profile storage-local down -v --remove-orphans >/dev/null 2>&1 || true
    rm -r "$TMP"
  fi
  exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT TERM

step() { printf '\n=== %s\n' "$1"; }

step "ambiente descartável (segredos sorteados na hora)"
(cd "$ROOT" && sh infra/scripts/gen-secrets.sh >/dev/null)
set_env() { # chave valor
  grep -v "^$1=" "$WEBAG_ENV_FILE" > "$TMP/env.next" || true
  printf '%s=%s\n' "$1" "$2" >> "$TMP/env.next"
  cat "$TMP/env.next" > "$WEBAG_ENV_FILE"
}
ADMIN_PW="Smoke!$(openssl rand -hex 12)"
set_env WEBAG_VERSION smoke
set_env API_HOST api.webag.test
set_env ADMIN_HOST admin.webag.test
set_env LOJISTA_HOST lojista.webag.test
set_env FILES_HOST arquivos.webag.test
set_env PUBLIC_HOST www.webag.test
set_env LETSENCRYPT_EMAIL smoke@webag.test
set_env S3_ENDPOINT https://arquivos.webag.test
set_env S3_PUBLIC_URL https://arquivos.webag.test/webag-public
set_env PAYMENT_PROVIDER none
set_env SMTP_HOST mailpit
set_env SMTP_PORT 1025
set_env SEED_ADMIN_EMAIL admin@webag.test
set_env SEED_ADMIN_PASSWORD "$ADMIN_PW"
# Valores FICTÍCIOS dos textos legais: em produção o seed falha se faltar algum ou se ficar o exemplo do env.prod.example (DEC-174).
set_env COMPANY_LEGAL_NAME ''
set_env COMPANY_NAME 'Operadora Ficticia do Smoke'
set_env COMPANY_CNPJ 'não há'
set_env COMPANY_ADDRESS 'Rua Ficticia, 1, Francisco Morato, SP'
set_env FORO_COMARCA 'Comarca Ficticia'
set_env DPO_NAME 'Encarregado Ficticio'
set_env DPO_EMAIL privacidade@webag.test
set_env SUPPORT_EMAIL ajuda@webag.test
set_env SUPPORT_WHATSAPP 5511999990000
set_env HOSTING_PROVIDER 'Hospedagem Ficticia'
set_env EMAIL_PROVIDER 'Envio Ficticio'
set_env MP_LEGAL_NAME 'Pagamentos Ficticios'
set_env AVISO_MUDANCA_DIAS 15

cat > "$TMP/override.yml" <<'YAML'
services:
  nginx:
    # Sem portas no host: o cliente do smoke fala com o nginx por dentro da rede.
    ports: !override []
  mailpit:
    image: axllent/mailpit:latest
    networks: [webag]
YAML

# CA de teste e certificado para os 5 nomes (no lugar do Let's Encrypt).
mkdir -p "$TMP/tls" "$TMP/state"
(
  cd "$TMP/tls"
  openssl req -x509 -newkey rsa:2048 -nodes -days 2 -subj '/CN=Webag smoke CA' -keyout ca.key -out ca.pem \
    -addext 'basicConstraints=critical,CA:TRUE' -addext 'keyUsage=critical,keyCertSign' 2>/dev/null
  openssl req -newkey rsa:2048 -nodes -subj '/CN=api.webag.test' -keyout privkey.pem -out server.csr 2>/dev/null
  printf 'subjectAltName=DNS:api.webag.test,DNS:admin.webag.test,DNS:lojista.webag.test,DNS:arquivos.webag.test,DNS:www.webag.test\nextendedKeyUsage=serverAuth\n' > ext.cnf
  openssl x509 -req -in server.csr -CA ca.pem -CAkey ca.key -CAcreateserial -days 2 -extfile ext.cnf -out server.pem 2>/dev/null
  cat server.pem ca.pem > fullchain.pem
)

step "build das imagens"
$P build

step "subida pelo script do guia (init-tls.sh --self-signed) + Mailpit"
sh "$ROOT/infra/scripts/init-tls.sh" --self-signed

all_running() {
  running=$($P ps --status running --services)
  for service in postgres redis api web nginx storage certbot backup; do
    printf '%s\n' "$running" | grep -qx "$service" || { echo "FALHA serviço $service não está no ar" >&2; exit 1; }
    echo "ok    $service no ar"
  done
}
step "todos os serviços do guia no ar (BUG-052)"
all_running

step "certificado da CA de teste e seed"
$P run --rm --no-deps -v "$TMP/tls:/smoke-tls:ro" --entrypoint sh certbot -c \
  'cp /smoke-tls/fullchain.pem /smoke-tls/privkey.pem /etc/letsencrypt/live/webag/'
$P exec -T nginx nginx -s reload
# --build: `prod.sh build` não constrói serviços do perfil tools e uma imagem antiga do seed passaria despercebida.
if refused=$($P run --rm --build -e FORO_COMARCA= seed 2>&1); then echo "FALHA o seed aceitou produção sem FORO_COMARCA" >&2; exit 1; fi
printf '%s\n' "$refused" | grep -q 'Nada foi gravado.*FORO_COMARCA' || { printf 'FALHA o seed falhou por outro motivo:\n%s\n' "$refused" >&2; exit 1; }
echo "ok    seed recusa produção com variável faltando (DEC-174)"
$P run --rm seed

client() { # etapa
  docker run --rm --network "$NETWORK" \
    --add-host api.webag.test:172.30.0.10 --add-host admin.webag.test:172.30.0.10 --add-host lojista.webag.test:172.30.0.10 \
    --add-host arquivos.webag.test:172.30.0.10 --add-host www.webag.test:172.30.0.10 \
    -e NODE_EXTRA_CA_CERTS=/ca.pem -e ADMIN_PW="$ADMIN_PW" \
    -v "$ROOT/infra/scripts/smoke-prod-compose.mjs:/smoke.mjs:ro" -v "$TMP/tls/ca.pem:/ca.pem:ro" -v "$TMP/state:/state" \
    "$NODE_IMAGE" node /smoke.mjs "$1"
}
# Chaves dos dois buckets, lidas direto do armazenamento (rede interna).
objects() {
  for bucket in webag-private webag-public; do
    $P run --rm --no-deps -T --entrypoint aws storage-init s3api list-objects-v2 --bucket "$bucket" --query 'Contents[].[Key]' --output text
  done
}
personal_keys() { sed -n '/"personalKeys"/,/]/p' "$TMP/state/state.json" | sed -n 's/^ *"\([^"]*\/[^"]*\)",\{0,1\}$/\1/p'; }

step "uso real: admin, banner, foto de produto, dados do cliente (BUG-051)"
client main

step "arquivos no armazenamento antes da exclusão da conta"
before=$(objects)
keys=$(personal_keys)
[ "$(printf '%s\n' "$keys" | grep -c .)" -eq 2 ] || { echo "FALHA esperava 2 chaves pessoais, veio: $keys" >&2; exit 1; }
for key in $keys; do
  printf '%s\n' "$before" | grep -qxF "$key" || { echo "FALHA $key não está no armazenamento" >&2; exit 1; }
  echo "ok    existe $key"
done
rejected=$(sed -n 's/^ *"rejectedKey": "\([^"]*\)",\{0,1\}$/\1/p' "$TMP/state/state.json")
[ -n "$rejected" ] || { echo "FALHA sem a chave do banner recusado" >&2; exit 1; }
if printf '%s\n' "$before" | grep -qxF "$rejected"; then echo "FALHA o banner recusado continua no armazenamento: $rejected" >&2; exit 1; fi
echo "ok    banner recusado apagado ($rejected)"

step "exclusão da conta (LGPD): os arquivos somem do armazenamento"
client delete
after=$(objects)
for key in $keys; do
  if printf '%s\n' "$after" | grep -qxF "$key"; then echo "FALHA $key continua no armazenamento" >&2; exit 1; fi
  echo "ok    apagado $key"
done

ips() { for s in api web; do printf '%s=%s ' "$s" "$(docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' "$($P ps -q "$s")")"; done; echo; }
recreate() { # rodada, ordem de subida
  step "recriar API e web, rodada $1 (BUG-053)"
  before_ips=$(ips)
  echo "antes:  $before_ips"
  $P rm -sf web api >/dev/null
  # Sobem um de cada vez, na ordem pedida: assim os IPs trocam entre si, como no relato do BUG-053.
  for service in $2; do $P up -d --no-deps "$service"; done
  echo "depois: $(ips)"
  [ "$(ips)" != "$before_ips" ] || { echo "FALHA os IPs não mudaram: a rodada não provou nada" >&2; exit 1; }
  client health
}
recreate 1 "web api"
recreate 2 "api web"

step "atualização como no guia (up -d --force-recreate api web)"
$P up -d --force-recreate --no-deps api web
client health

step "religar tudo com o nginx por último (IP fixo do nginx não é tomado por outro contêiner)"
$P stop
for service in certbot backup storage redis postgres web api nginx; do
  docker start "$($P ps -a -q "$service")" >/dev/null
  echo "ok    iniciado $service"
done
$P up -d
all_running
client health

step "SMOKE OK"
