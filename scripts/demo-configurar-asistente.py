"""Configura únicamente el rol de lectura de la demo Supabase local.

La URL con la contraseña se escribe en stdout para ser capturada por demo-up;
no imprimirla en terminales ni logs. La credencial persiste en un archivo
local ignorado por Git y se regenera si la base demo se reinicia.
"""
import os
from pathlib import Path
import secrets
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
CONTAINER = "supabase_db_sihs"
SECRETO = ROOT / "supabase/.temp/sihs-asistente-demo"
MIGRACION = ROOT / "supabase/migrations/20261130210538_asistente_consultas_lectura.sql"
MIGRACION_HORARIOS = ROOT / "supabase/migrations/20261130212327_asistente_horarios_instructores.sql"


def psql(sql):
    result = subprocess.run(
        ["docker", "exec", "-i", CONTAINER, "psql", "-U", "postgres", "-d", "postgres", "-At", "-v", "ON_ERROR_STOP=1", "-1"],
        input=sql, text=True, capture_output=True,
    )
    if result.returncode:
        raise RuntimeError("No se pudo configurar el rol del asistente en la demo local")
    return result.stdout.strip()


def main():
    existe_grupo = psql("select exists(select 1 from pg_roles where rolname='sihs_asistente_lectura');")
    if existe_grupo == "f":
        psql(MIGRACION.read_text())
    existe_vista = psql("select to_regclass('sihs_consultas.instructores') is not null;")
    if existe_vista == "f":
        psql(MIGRACION_HORARIOS.read_text())
    existe_login = psql("select exists(select 1 from pg_roles where rolname='sihs_asistente_demo');")
    SECRETO.parent.mkdir(parents=True, exist_ok=True)
    if SECRETO.exists():
        clave = SECRETO.read_text().strip()
        if not clave or not all(c.isalnum() or c in "-_" for c in clave):
            raise RuntimeError("La credencial local de demo no es válida")
    else:
        clave = secrets.token_urlsafe(32)
        fd = os.open(SECRETO, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(fd, "w") as archivo:
            archivo.write(clave)
    if existe_login == "f":
        psql(f"create role sihs_asistente_demo login password '{clave}' nosuperuser nocreatedb nocreaterole nobypassrls; grant sihs_asistente_lectura to sihs_asistente_demo;")
    else:
        # Solo existe en el proyecto local; conserva acceso sin modificar
        # sus privilegios. El backend verifica esos privilegios al consultar.
        psql(f"alter role sihs_asistente_demo password '{clave}';")
    print(f"postgresql+psycopg://sihs_asistente_demo:{clave}@host.docker.internal:54322/postgres")


if __name__ == "__main__":
    try:
        main()
    except (OSError, RuntimeError) as exc:
        print(str(exc), file=sys.stderr)
        sys.exit(1)
