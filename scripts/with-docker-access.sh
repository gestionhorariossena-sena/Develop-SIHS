#!/usr/bin/env bash
set -euo pipefail

case "${1:-}" in
  demo-up|demo-reset|demo-down) ;;
  *) echo "Uso: $0 demo-up|demo-reset|demo-down" >&2; exit 2 ;;
esac

script="scripts/$1.sh"

if docker info --format '{{.ServerVersion}}' >/dev/null 2>&1; then
  exec bash "$script"
fi

# La membresía de grupo puede existir en /etc/group sin estar activa en la
# terminal actual. newgrp abre un subshell con ese grupo sin pedir contraseña.
if id -nG "$(id -un)" | tr ' ' '\n' | grep -qx docker && command -v newgrp >/dev/null; then
  printf 'exec bash %s\n' "$script" | newgrp docker
  exit $?
fi

echo 'Docker no está accesible para este usuario. Comprueba que Docker esté iniciado y que tu cuenta pertenezca al grupo docker.' >&2
exit 1
