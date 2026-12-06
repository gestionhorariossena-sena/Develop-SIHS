import asyncio

import pytest
from pydantic import ValidationError

from app.ai.consultas_estructuradas import Plan, compilar, ejecutar, proponer_plan, responder_conversacion
from app.ai.ports import ChatResponse, ConfigError, InvalidResponseError
from app.models.programa import Programa
from app.models.competencia_formacion import CompetenciaFormacion


class Chat:
    def __init__(self, respuesta):
        self.respuesta = respuesta

    async def chat(self, request):
        return ChatResponse(self.respuesta)


def test_consulta_relacion_y_filtra_por_valor(db_session):
    db_session.add(Programa(idPrograma=1, codigoPrograma="ADSO", nombrePrograma="Software", idCoordinacion=1))
    db_session.add(Programa(idPrograma=2, codigoPrograma="OTRO", nombrePrograma="Otro", idCoordinacion=1))
    db_session.add(CompetenciaFormacion(idCompetencia=1, codigo="C1", descripcion="Programar", idPrograma=1))
    db_session.add(CompetenciaFormacion(idCompetencia=2, codigo="C2", descripcion="Otra", idPrograma=2))
    db_session.flush()
    plan = Plan.model_validate({"tabla": "programas", "unir": ["competencias"],
        "campos": ["competencias.descripcion"],
        "filtros": [{"campo": "programas.codigo", "operador": "igual", "valor": "ADSO"}]})
    assert db_session.execute(compilar(plan)).all() == [("Programar", 1, 1)]
    plan.filtros[0].valor = "ADSO' OR 1=1 --"
    assert db_session.execute(compilar(plan)).all() == []


def test_conteo_no_se_trunca(db_session):
    db_session.add_all([Programa(idPrograma=i, codigoPrograma=f"P{i}", nombrePrograma=f"Programa {i}", idCoordinacion=1) for i in range(1, 60)])
    db_session.flush()
    assert db_session.execute(compilar(Plan(tabla="programas", operacion="contar"))).scalar_one() == 59


def test_conteo_de_horarios_solo_incluye_activos():
    sql = str(compilar(Plan(tabla='horarios', operacion='contar')))
    assert 'horarios.activo IS true' in sql


def test_instructores_usa_vista_restringida():
    sql = str(compilar(Plan(tabla='instructores', operacion='contar')))
    assert 'sihs_consultas.instructores' in sql
    assert 'usuarios' not in sql


@pytest.mark.parametrize("data", [
    {"tabla": "usuarios", "campos": ["usuarios.email"]},
    {"tabla": "programas", "campos": ["programas.nombre"], "sql": "DROP TABLE programas"},
    {"tabla": "programas", "unir": ["resultados"], "campos": ["resultados.codigo"]},
    {"tabla": "programas", "unir": ["competencias"], "operacion": "contar"},
    {"tabla": "programas", "campos": ["usuarios.email"]},
])
def test_rechaza_planes_fuera_del_glosario(data):
    with pytest.raises((ValidationError, ValueError)):
        compilar(Plan.model_validate(data))


def test_modelo_sin_capacidad_se_abstiene():
    assert asyncio.run(proponer_plan(Chat('{"no_soportado":true}'), "¿Cuánto gana alguien?")) is None


def test_pregunta_general_es_conversacion_sin_fuentes():
    assert asyncio.run(proponer_plan(Chat('{"conversacion":true}'), '¿Qué es una competencia?')) == 'conversacion'
    respuesta = asyncio.run(responder_conversacion(Chat('Es un conjunto de capacidades.'), '¿Qué es?', []))
    assert respuesta['tipo'] == 'conversacion'
    assert respuesta['resultados'] == []


def test_rechaza_sql_y_campos_inventados_del_modelo():
    with pytest.raises(InvalidResponseError):
        asyncio.run(proponer_plan(Chat('{"tabla":"programas","campos":["usuarios.email"]}'), "pregunta"))


def test_endpoint_no_permite_roles_no_autorizados(client, autenticar_como):
    _, headers = autenticar_como("Aprendiz")
    assert client.post("/api/v1/asistente-rag/preguntar", json={"pregunta": "programas"}, headers=headers).status_code == 403


def test_saludo_no_consulta_la_base_ni_el_modelo(client, autenticar_como, monkeypatch):
    _, headers = autenticar_como('Coordinador')
    monkeypatch.setattr('app.api.v1.asistente_rag.settings.ai_consultas_database_url', 'configurada')
    response = client.post('/api/v1/asistente-rag/preguntar', json={'pregunta': 'hola?'}, headers=headers)
    assert response.status_code == 200
    assert '¡Hola!' in response.json()['respuesta']
    assert response.json()['resultados'] == []


def test_no_usa_una_base_de_datos_distinta(monkeypatch):
    from app.ai.consultas_estructuradas import settings
    monkeypatch.setattr(settings, 'database_url', 'postgresql+psycopg://usuario@ejemplo.local/principal')
    monkeypatch.setattr(settings, 'ai_consultas_database_url', 'postgresql+psycopg://otro@otra.local/principal')
    with pytest.raises(ConfigError):
        ejecutar(Plan(tabla='programas', campos=['programas.nombre']))


def test_endpoint_usa_plan_validado(client, autenticar_como, monkeypatch):
    _, headers = autenticar_como('Coordinador')
    monkeypatch.setattr('app.api.v1.asistente_rag.settings.ai_consultas_database_url', 'configurada')
    async def plan(chat, pregunta, historial):
        return Plan(tabla='programas', operacion='contar')
    monkeypatch.setattr('app.api.v1.asistente_rag.proponer_plan', plan)
    monkeypatch.setattr('app.api.v1.asistente_rag.ejecutar', lambda p: {'respuesta': '2 programas [1]', 'resultados': []})
    response = client.post('/api/v1/asistente-rag/preguntar', json={'pregunta': '¿Cuántos programas?'}, headers=headers)
    assert response.status_code == 200
    assert response.json()['respuesta'] == '2 programas [1]'
