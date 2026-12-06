import asyncio

import pytest

from app.ai.ports import ChatResponse
from app.ai.rag_answer import responder_con_fuentes


class Chat:
    def __init__(self, content):
        self.content = content
        self.calls = 0

    async def chat(self, request):
        self.calls += 1
        return ChatResponse(self.content)


FUENTES = [{"tabla": "programas", "id": "1", "contenido": "ADSO | Software", "similitud": None}]


def test_respuesta_con_fuentes_comprobadas():
    chat = Chat('{"respuesta":"El programa es ADSO [1]", "fuentes":[1]}')
    result = asyncio.run(responder_con_fuentes(chat, "¿Qué programa?", FUENTES))
    assert result["resultados"][0]["referencia"] == 1
    assert result["resultados"][0]["id"] == "1"


@pytest.mark.parametrize("contenido", [
    '{"respuesta":"Es ADSO [2]", "fuentes":[2]}',
    '{"respuesta":"Es ADSO", "fuentes":[1]}',
    '{"respuesta":"Es ADSO [1]", "fuentes":[]}',
    'no es json',
])
def test_rechaza_citas_inexistentes_o_inconsistentes(contenido):
    resultado = asyncio.run(responder_con_fuentes(Chat(contenido), "pregunta", FUENTES))
    assert "Revisa las fuentes" in resultado['respuesta']
    assert resultado['resultados'][0]['id'] == '1'


def test_sin_evidencia_no_llama_al_modelo():
    chat = Chat("")
    result = asyncio.run(responder_con_fuentes(chat, "pregunta", []))
    assert chat.calls == 0
    assert result["resultados"] == []


def test_endpoint_restringe_a_gestion(client, autenticar_como):
    _, headers = autenticar_como("Aprendiz")
    response = client.post('/api/v1/asistente-rag/preguntar', json={'pregunta': 'software'}, headers=headers)
    assert response.status_code == 403


def test_endpoint_integra_busqueda_y_chat(client, autenticar_como, monkeypatch):
    _, headers = autenticar_como("Coordinador")
    monkeypatch.setattr('app.api.v1.asistente_rag.settings.ai_embeddings_provider', '')
    monkeypatch.setattr('app.api.v1.asistente_rag.buscar_catalogos_texto', lambda db, pregunta: FUENTES)
    monkeypatch.setattr('app.api.v1.asistente_rag.AIAdapterFactory.chat', lambda self: Chat('{"respuesta":"ADSO [1]", "fuentes":[1]}'))
    response = client.post('/api/v1/asistente-rag/preguntar', json={'pregunta': 'software'}, headers=headers)
    assert response.status_code == 200
    assert response.json()['resultados'][0]['tabla'] == 'programas'
