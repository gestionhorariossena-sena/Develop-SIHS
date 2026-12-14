import asyncio
from types import SimpleNamespace

import httpx
import pytest

from app.ai.adapters.ollama_embeddings import OllamaEmbeddingsAdapter
from app.ai.ports import EmbeddingsRequest, InvalidResponseError


def test_ollama_lote_y_dimension():
    def responder(request):
        assert request.url.path == "/api/embed"
        return httpx.Response(200, json={"embeddings": [[0.1, 0.2], [0.3, 0.4]]})
    config = SimpleNamespace(ai_embeddings_base_url="http://localhost:11434", ai_embeddings_model="bge-m3", ai_embeddings_dimensions=2)
    adapter = OllamaEmbeddingsAdapter(config, transport=httpx.MockTransport(responder))
    result = asyncio.run(adapter.embed(EmbeddingsRequest(["uno", "dos"])))
    assert result.model == "bge-m3" and result.vectors == [[0.1, 0.2], [0.3, 0.4]]


def test_ollama_rechaza_dimension_incompatible():
    config = SimpleNamespace(ai_embeddings_base_url="http://localhost:11434", ai_embeddings_model="bge-m3", ai_embeddings_dimensions=2)
    adapter = OllamaEmbeddingsAdapter(config, transport=httpx.MockTransport(lambda request: httpx.Response(200, json={"embeddings": [[0.1]]})))
    with pytest.raises(InvalidResponseError):
        asyncio.run(adapter.embed(EmbeddingsRequest(["uno"])))


def test_consulta_no_soportada_usa_rag_con_chat_independiente(monkeypatch):
    from app.api.v1 import asistente_rag

    class Factory:
        def __init__(self, settings):
            pass
        def chat(self):
            return "chat"
        def embeddings(self):
            return "embeddings"

    async def plan(*args):
        return None

    async def recuperar(db, proveedor, pregunta):
        assert proveedor == "embeddings"
        return [{"tabla": "programas", "id": "1", "contenido": "software"}]

    async def responder(chat, pregunta, fuentes):
        assert chat == "chat" and fuentes[0]["id"] == "1"
        return {"respuesta": "resultado", "resultados": fuentes}

    monkeypatch.setattr(asistente_rag.settings, "ai_consultas_database_url", "postgresql://demo")
    monkeypatch.setattr(asistente_rag.settings, "ai_embeddings_provider", "ollama")
    monkeypatch.setattr(asistente_rag, "AIAdapterFactory", Factory)
    monkeypatch.setattr(asistente_rag, "proponer_plan", plan)
    monkeypatch.setattr(asistente_rag, "buscar_catalogos", recuperar)
    monkeypatch.setattr(asistente_rag, "responder_con_fuentes", responder)
    result = asyncio.run(asistente_rag.preguntar(asistente_rag.Consulta(pregunta="busca temas de software"), db=object(), usuario=object()))
    assert result["respuesta"] == "resultado"


def test_cuota_de_chat_devuelve_fuentes_sin_inventar_respuesta(monkeypatch):
    from app.api.v1 import asistente_rag
    from app.ai.ports import QuotaError

    class Factory:
        def __init__(self, settings): pass
        def chat(self): return object()
        def embeddings(self): return object()

    async def plan(*args): raise QuotaError()
    async def recuperar(*args): return [{"tabla": "programas", "id": "1", "contenido": "Software"}]
    monkeypatch.setattr(asistente_rag.settings, "ai_consultas_database_url", "postgresql://demo")
    monkeypatch.setattr(asistente_rag.settings, "ai_embeddings_provider", "ollama")
    monkeypatch.setattr(asistente_rag, "AIAdapterFactory", Factory)
    monkeypatch.setattr(asistente_rag, "proponer_plan", plan)
    monkeypatch.setattr(asistente_rag, "buscar_catalogos", recuperar)
    result = asyncio.run(asistente_rag.preguntar(asistente_rag.Consulta(pregunta="software"), db=object(), usuario=object()))
    assert "sin una respuesta generada" in result['respuesta']
    assert result['resultados'][0]['referencia'] == 1
