#!/usr/bin/env bash
set -euo pipefail

# Supabase CLI ejecuta Postgres, Auth, API, Studio y su propio buzón SMTP.
# Compose incorpora además Mailpit dedicado a las invitaciones de SIHS.
# El frontend y backend reciben únicamente
# las credenciales efímeras del stack local.
"$(dirname "$0")/ensure-docker.sh"
supabase start >/dev/null

eval "$(supabase status -o env)"

: "${API_URL:?Supabase local no entregó API_URL}"
: "${DB_URL:?Supabase local no entregó DB_URL}"
: "${ANON_KEY:?Supabase local no entregó ANON_KEY}"
: "${SERVICE_ROLE_KEY:?Supabase local no entregó SERVICE_ROLE_KEY}"

# `supabase start` puede terminar antes de que Kong/API acepte tráfico, o
# devolver éxito aunque Docker haya detenido un servicio durante una
# actualización. No levantar SIHS contra un stack a medio iniciar: la API
# necesita Auth y PostgreSQL desde su primer request.
if ! curl --fail --silent --show-error --max-time 15 "${API_URL}/rest/v1/" >/dev/null; then
  echo "Supabase local no quedó listo en ${API_URL}. Revisa: supabase status y docker ps --filter name=supabase_." >&2
  exit 1
fi

export DEMO_DATABASE_URL="${DB_URL/127.0.0.1/host.docker.internal}"
export DEMO_SUPABASE_INTERNAL_URL="${API_URL/127.0.0.1/host.docker.internal}"
export DEMO_SUPABASE_ANON_KEY="$ANON_KEY"
export DEMO_SUPABASE_SERVICE_ROLE_KEY="$SERVICE_ROLE_KEY"
export DEMO_AI_CONSULTAS_DATABASE_URL="$(python3 "$(dirname "$0")/demo-configurar-asistente.py")"

compose_files=(-f compose.demo.yml)
if [[ "${DEMO_AI_LOCAL:-0}" == 1 ]]; then
  "$(dirname "$0")/demo-ai-bridge.sh"
  compose_files+=(-f compose.demo.ai.yml)
fi
docker compose "${compose_files[@]}" up -d --build

# El esquema base de Supabase puede preceder a nuevas migraciones de Alembic.
# Hay varias ramas, por lo que se deben aplicar todas las revisiones finales.
docker compose "${compose_files[@]}" exec -T backend alembic upgrade heads
