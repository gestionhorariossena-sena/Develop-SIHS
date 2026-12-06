#!/usr/bin/env bash
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
sockets="$root/supabase/.temp/sihs-ai-sockets"
command -v socat >/dev/null || { echo 'Instala socat para conectar la IA local con Docker.' >&2; exit 1; }
mkdir -p "$sockets"
for item in chat:3001 embeddings:11434; do
  name="${item%:*}"; port="${item#*:}"; socket="$sockets/$name.sock"
  if curl --silent --max-time 2 --unix-socket "$socket" -o /dev/null http://localhost/; then
    continue
  fi
  rm -f "$socket"
  nohup socat "UNIX-LISTEN:$socket,fork,unlink-early,mode=0600" "TCP:127.0.0.1:$port" </dev/null >"$sockets/$name.log" 2>&1 &
  for _ in {1..20}; do [[ -S "$socket" ]] && break; sleep 0.1; done
  [[ -S "$socket" ]] || { echo "No se pudo iniciar el puente $name." >&2; exit 1; }
done
