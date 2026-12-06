"""S6 Dayana: compare frontend-facing HTTP contracts with PostgreSQL results."""

import os
import uuid
from datetime import date, time, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import sessionmaker

from app.core.database import Base, get_db
from app.main import app
from app.models.ambiente import Ambiente
from app.models.competencia_formacion import CompetenciaFormacion
from app.models.coordinacion import Coordinacion
from app.models.dia_semana import DiaSemana
from app.models.ficha import Ficha
from app.models.horario import Horario, horario_dia
from app.models.jornada import Jornada
from app.models.programa import Programa
from app.models.resultado_aprendizaje import ResultadoAprendizaje
from app.models.rol import Rol
from app.models.sede import Sede
from app.models.trimestre import Trimestre
from app.models.usuario import Usuario
from app.models.usuario_rol import UsuarioRol

DATABASE_URL_ENV = "SIHS_TEST_DATABASE_URL"
EXPECTED_DATABASE_URL = "postgresql+psycopg://sihs_test:sihs_test_only@127.0.0.1:55440/sihs_test"


@pytest.fixture(scope="module")
def pg_sessions():
    database_url = os.environ.get(DATABASE_URL_ENV)
    if not database_url:
        pytest.skip(f"define {DATABASE_URL_ENV} para usar PostgreSQL de pruebas")

    parsed_url = make_url(database_url)
    expected_url = make_url(EXPECTED_DATABASE_URL)
    assert parsed_url.drivername == "postgresql+psycopg", "se requiere PostgreSQL mediante psycopg"
    assert parsed_url.username == expected_url.username and parsed_url.password == expected_url.password, (
        "solo se admite la credencial local desechable de docker-compose.postgres.yml"
    )
    assert parsed_url.host == "127.0.0.1" and parsed_url.port == 55440, (
        "solo se admite la instancia local de PostgreSQL de pruebas"
    )
    assert parsed_url.database == "sihs_test", "se rechaza cualquier base distinta de sihs_test"

    engine = create_engine(
        database_url,
        connect_args={"client_encoding": "utf8", "prepare_threshold": None},
        pool_pre_ping=True,
    )
    sessions = sessionmaker(autocommit=False, autoflush=False, bind=engine, expire_on_commit=False)

    with engine.connect() as connection:
        assert connection.dialect.name == "postgresql"
        assert connection.scalar(text("SELECT current_database()")) == "sihs_test"

    with engine.begin() as connection:
        connection.execute(text(
            "DO $$ BEGIN CREATE TYPE tipo_sede AS ENUM "
            "('principal', 'secundaria', 'alterna'); "
            "EXCEPTION WHEN duplicate_object THEN NULL; END $$"
        ))
        connection.execute(text(
            "DO $$ BEGIN CREATE TYPE estado_trimestre AS ENUM "
            "('planeado', 'activo', 'finalizado'); "
            "EXCEPTION WHEN duplicate_object THEN NULL; END $$"
        ))
    Base.metadata.create_all(bind=engine)

    try:
        yield sessions
    finally:
        app.dependency_overrides.pop(get_db, None)
        engine.dispose()


def _vaciar_tablas(sessions):
    with sessions() as session:
        tables = ", ".join(f'"{table.name}"' for table in Base.metadata.tables.values())
        session.execute(text(f"TRUNCATE TABLE {tables} RESTART IDENTITY CASCADE"))
        session.commit()


@pytest.fixture(autouse=True)
def limpiar_datos_entre_tests(pg_sessions):
    _vaciar_tablas(pg_sessions)
    yield
    _vaciar_tablas(pg_sessions)


@pytest.fixture()
def pg_client(pg_sessions):
    def override_get_db():
        with pg_sessions() as session:
            yield session

    app.dependency_overrides[get_db] = override_get_db
    try:
        with TestClient(app) as client:
            yield client
    finally:
        app.dependency_overrides.pop(get_db, None)


def _crear_usuario(pg_sessions, *, rol: str | None = None):
    user_id = uuid.uuid4()
    email = f"{user_id}@example.test"
    with pg_sessions() as session:
        usuario = Usuario(idUsuario=user_id, nombre="Usuario S6", email=email)
        session.add(usuario)
        if rol:
            rol_db = session.query(Rol).filter_by(nombre=rol).one_or_none()
            if rol_db is None:
                rol_db = Rol(nombre=rol)
                session.add(rol_db)
                session.flush()
            session.add(UsuarioRol(idUsuario=user_id, idRol=rol_db.idRol))
        session.commit()
    return user_id, email


def _crear_horario_publicado(pg_sessions, instructor_id):
    hoy = date.today()
    sufijo = uuid.uuid4().hex[:8]
    with pg_sessions() as session:
        coordinacion = Coordinacion(nombreCoordinacion=f"Coordinación S6 {sufijo}")
        trimestre = Trimestre(
            nombre=f"T-S6-{sufijo}",
            fechaInicio=hoy - timedelta(days=30),
            fechaFin=hoy + timedelta(days=90),
            estado="activo",
        )
        sede = Sede(nombre=f"Sede S6 {sufijo}", direccion="Local", tipo="principal")
        jornada = Jornada(nombreJornada="Mañana")
        dia = DiaSemana(nombreDia="Lunes")
        session.add_all([coordinacion, trimestre, sede, jornada, dia])
        session.flush()

        programa = Programa(
            codigoPrograma=f"S6-{sufijo}",
            nombrePrograma="Programa de prueba S6",
            nivelFormacion="Técnico",
            activo=True,
            idCoordinacion=coordinacion.idCoordinacion,
        )
        session.add(programa)
        session.flush()

        ambiente = Ambiente(
            numero_ambiente=uuid.uuid4().int % 90000 + 10000,
            nombre="Ambiente S6",
            tipo_ambiente="especial",
            estado_ambiente="disponible",
            sede_id=sede.id,
        )
        ficha = Ficha(
            codigoFicha=f"S6-{sufijo}",
            idPrograma=programa.idPrograma,
            idTrimestre=trimestre.idTrimestre,
            idSede=sede.id,
        )
        competencia = CompetenciaFormacion(
            codigo=f"COMP-{sufijo}",
            descripcion="Competencia de prueba S6",
            idPrograma=programa.idPrograma,
        )
        session.add_all([ambiente, ficha, competencia])
        session.flush()

        resultado = ResultadoAprendizaje(
            codigo=f"RA-{sufijo}",
            descripcion="Resultado de prueba S6",
            idCompetencia=competencia.idCompetencia,
        )
        session.add(resultado)
        session.flush()

        horario = Horario(
            horaInicio=time(8, 0),
            horaFin=time(10, 0),
            idJornada=jornada.idJornada,
            idTrimestre=trimestre.idTrimestre,
            idAmbiente=ambiente.id,
            idInstructor=instructor_id,
            idFicha=ficha.idFicha,
            idResultado=resultado.idResultado,
            activo=True,
            publicado=True,
        )
        session.add(horario)
        session.flush()
        session.execute(horario_dia.insert().values(idHorario=horario.idHorario, idDia=dia.idDia))
        horario_id = horario.idHorario
        session.commit()
    return horario_id


def test_lista_horario_publicado_devuelve_contrato_real_de_frontend(pg_sessions, pg_client, fake_supabase):
    instructor_id, email = _crear_usuario(pg_sessions, rol="Instructor")
    horario_id = _crear_horario_publicado(pg_sessions, instructor_id)
    token = f"s6-dayana-{uuid.uuid4()}"
    fake_supabase(token, id=str(instructor_id), email=email)

    response = pg_client.get(
        "/api/v1/usuarios/me/horarios",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert response.status_code == 200
    assert response.headers["content-type"].startswith("application/json")
    body = response.json()
    assert len(body) == 1
    horario = body[0]
    assert horario["idHorario"] == horario_id
    assert horario["idInstructor"] == str(instructor_id)
    assert horario["publicado"] is True
    assert horario["dias"] == [1]
    assert {
        "horaInicio",
        "horaFin",
        "idJornada",
        "idTrimestre",
        "idAmbiente",
        "idFicha",
        "idResultado",
        "instructorNombre",
        "fichaCodigo",
        "ambienteNombre",
        "resultadoDescripcion",
    }.issubset(horario)


def test_rango_de_fechas_incompleto_devuelve_422_con_detail_real(pg_sessions, pg_client, fake_supabase):
    instructor_id, email = _crear_usuario(pg_sessions, rol="Instructor")
    token = f"s6-dayana-{uuid.uuid4()}"
    fake_supabase(token, id=str(instructor_id), email=email)

    response = pg_client.get(
        f"/api/v1/usuarios/me/horarios?fechaInicio={date.today().isoformat()}",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert response.status_code == 422
    assert response.headers["content-type"].startswith("application/json")
    assert response.json() == {"detail": "fechaInicio y fechaFin deben enviarse juntas."}


def test_sin_horarios_publicados_devuelve_lista_vacia_real(pg_sessions, pg_client, fake_supabase):
    instructor_id, email = _crear_usuario(pg_sessions, rol="Instructor")
    token = f"s6-dayana-{uuid.uuid4()}"
    fake_supabase(token, id=str(instructor_id), email=email)

    response = pg_client.get(
        "/api/v1/usuarios/me/horarios",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert response.status_code == 200
    assert response.headers["content-type"].startswith("application/json")
    assert response.json() == []


def test_sin_periodos_publicados_devuelve_lista_vacia_real(pg_sessions, pg_client, fake_supabase):
    instructor_id, email = _crear_usuario(pg_sessions, rol="Instructor")
    token = f"s6-dayana-{uuid.uuid4()}"
    fake_supabase(token, id=str(instructor_id), email=email)

    response = pg_client.get(
        "/api/v1/usuarios/me/periodos-horario",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert response.status_code == 200
    assert response.headers["content-type"].startswith("application/json")
    assert response.json() == []


def test_horario_inexistente_devuelve_404_con_detail_real(pg_sessions, pg_client, fake_supabase):
    coordinator_id, email = _crear_usuario(pg_sessions, rol="Coordinador")
    token = f"s6-dayana-{uuid.uuid4()}"
    fake_supabase(token, id=str(coordinator_id), email=email)
    missing_id = uuid.uuid4().int % 1_000_000_000 + 1

    response = pg_client.get(
        f"/api/v1/horarios/{missing_id}",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert response.status_code == 404
    assert response.headers["content-type"].startswith("application/json")
    assert response.json() == {"detail": "Horario no encontrado"}
