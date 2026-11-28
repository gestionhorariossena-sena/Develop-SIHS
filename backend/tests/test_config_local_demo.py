"""El demo local se acepta sin relajar la validación de proyectos remotos."""

import pytest

from app.core.config import Settings


LOCAL = {
    "app_env": "demo",
    "supabase_url": "http://host.docker.internal:54321",
    "database_url": "postgresql://postgres:local@host.docker.internal:54322/postgres",
    "alembic_database_url": "postgresql://postgres:local@host.docker.internal:54322/postgres",
    "supabase_anon_key": "clave-local",
    "supabase_service_role_key": "clave-servicio-local",
}


def test_acepta_stack_supabase_local():
    assert Settings(_env_file=None, **LOCAL).app_env == "demo"


@pytest.mark.parametrize(
    "cambio",
    [
        {"supabase_url": "https://otro-dominio.example"},
        {"database_url": "postgresql://postgres:local@host.docker.internal:54323/postgres"},
        {"supabase_service_role_key": ""},
    ],
)
def test_rechaza_configuracion_local_incompleta_o_ajena(cambio):
    with pytest.raises(RuntimeError):
        Settings(_env_file=None, **(LOCAL | cambio))
