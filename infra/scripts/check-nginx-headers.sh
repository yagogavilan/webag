#!/bin/sh
# Sobe o nginx de produção (mesmos modelos e snippets) num contêiner descartável e confere o Permissions-Policy por host e caminho (B3 / WB-421).
# Precisa de Docker, openssl e curl no host; não usa o .env nem toca no compose. Uso: sh infra/scripts/check-nginx-headers.sh
set -eu
INFRA=$(cd "$(dirname "$0")/.." && pwd)
TMP=$(mktemp -d)
NAME=webag-nginx-check-$$
# Rede própria: nela o DNS do Docker (127.0.0.11, usado pelo resolver do nginx) responde; api e web não existem, e o 502 já basta para os cabeçalhos.
trap 'docker rm -f "$NAME" >/dev/null 2>&1 || true; docker network rm "$NAME" >/dev/null 2>&1 || true; rm -r "$TMP"' EXIT
docker network create "$NAME" >/dev/null
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=webag -keyout "$TMP/privkey.pem" -out "$TMP/fullchain.pem" >/dev/null 2>&1
chmod 644 "$TMP"/*.pem

docker run -d --name "$NAME" --network "$NAME" -p 127.0.0.1::443 \
  -e API_HOST=api.test -e ADMIN_HOST=admin.test -e LOJISTA_HOST=lojista.test -e FILES_HOST=files.test -e PUBLIC_HOST=www.test \
  -e NGINX_ENVSUBST_FILTER='^(API|ADMIN|LOJISTA|FILES|PUBLIC)_HOST$' \
  -v "$INFRA/nginx/templates:/etc/nginx/templates:ro" -v "$INFRA/nginx/snippets:/etc/nginx/snippets:ro" \
  -v "$TMP:/etc/letsencrypt/live/webag:ro" nginx:stable-alpine >/dev/null

i=0
until docker exec "$NAME" wget -qO- http://127.0.0.1/healthz >/dev/null 2>&1; do
  i=$((i + 1))
  [ "$i" -lt 40 ] || { docker logs "$NAME" >&2; exit 1; }
  sleep 0.5
done

PORT=$(docker port "$NAME" 443/tcp | head -1 | sed 's/.*://')
fail=0
check() { # host caminho valor-esperado-da-geolocalização
  got=$(curl -sk --noproxy '*' -o /dev/null -D - --resolve "$1:$PORT:127.0.0.1" "https://$1:$PORT$2" | tr -d '\r' | grep -i '^permissions-policy:' || true)
  case "$got" in
    *"geolocation=$3,"*) [ "$(printf '%s\n' "$got" | wc -l)" -eq 1 ] && echo "ok    $1$2 geolocation=$3" && return 0 ;;
  esac
  echo "FALHA $1$2 esperado geolocation=$3, veio: ${got:-sem cabeçalho}"
  fail=1
}

check admin.test /admin '(self)'
check admin.test /admin/lojas/1 '(self)'
check lojista.test /lojista '(self)'
check lojista.test /lojista/onboarding/2 '(self)'
check admin.test /api/session/admin '()'
check admin.test /administracao '()'
check admin.test /lojista '()'
check lojista.test /admin '()'
check lojista.test /api/proxy/lojista '()'
check www.test / '()'
check www.test /admin '()'
check www.test /lojista '()'
check api.test /health '()'
check api.test /admin '()'
exit $fail
