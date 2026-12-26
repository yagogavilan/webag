#!/bin/sh
# Sobe o nginx de produção (mesmos modelos e snippets) num contêiner descartável e confere o Permissions-Policy por host e caminho (B3 / WB-421),
# os limites por IP (BUG-059) e as recusas do host de arquivos (revisão v1.2 §9.7-1).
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

# BUG-059 e revisão v1.2 §9.7-1. Sem api/web/storage no ar, o que passa pelo nginx vira 502; 429/403/404 são recusas do próprio nginx.
codes() { # host caminho quantidade: dispara em paralelo e imprime um código por linha
  curl -sk --noproxy '*' -Z --parallel-max 100 -o /dev/null -w '%{http_code}\n' --resolve "$1:$PORT:127.0.0.1" "https://$1:$PORT$2?[1-$3]" 2>/dev/null || true
}
expect() { # descrição condição
  if eval "$2"; then echo "ok    $1"; else echo "FALHA $1"; fail=1; fi
}
# A zona dos estáticos é uma só por IP (vale para os 3 hosts): a pausa esvazia o que a rodada anterior consumiu.
for host in admin.test lojista.test www.test; do
  got=$(codes "$host" /_next/static/chunks/a.js 600)
  expect "$host: 600 estáticos de um IP sem 429" '[ "$(printf "%s\n" "$got" | grep -c .)" -eq 600 ] && ! printf "%s\n" "$got" | grep -q "^429"'
  sleep 5
done
got=$(codes admin.test /api/session/admin 400)
expect "admin.test: rajada em /api/session continua limitada (429)" 'printf "%s\n" "$got" | grep -q "^429"'
one() { # método host caminho
  curl -sk --noproxy '*' --path-as-is -o /dev/null -w '%{http_code}' -X "$1" --resolve "$2:$PORT:127.0.0.1" "https://$2:$PORT$3"
}
sleep 5
got=$(one GET admin.test '/api/proxy/admin/x%2f..%2f..%2f..%2f..%2f_next/static/a.js')
expect "caminho disfarçado de estático é recusado (404, veio $got)" '[ "$got" = 404 ]'
for q in delete uploads; do
  got=$(one POST files.test "/webag-public?$q")
  expect "files.test: POST ?$q recusado (403, veio $got)" '[ "$got" = 403 ]'
done
got=$(one POST files.test /webag-public)
expect "files.test: POST sem query segue para o armazenamento (veio $got)" '[ "$got" != 403 ]'
exit $fail
