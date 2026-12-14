"""Contratos del adaptador nuevo, sin llamadas a proveedores externos."""

import asyncio

import httpx
import pytest

from app.ai.adapters.gemini_adapter import GeminiChatAdapter, GeminiStructuredAdapter
from app.ai.client import AIServiceError
from app.ai.legacy_adapter import generar_json
from app.ai.ports import (
    AIAdapterFactory,
    ChatMessage,
    ChatRequest,
    ConfigError,
    InvalidResponseError,
    QuotaError,
    StructuredRequest,
)
from app.core.config import Settings


def _settings(**overrides):
    return Settings(_env_file=None, gemini_api_key="clave-de-prueba", **overrides)


def test_factory_selecciona_proveedores_por_configuracion():
    factory = AIAdapterFactory(_settings())
    assert isinstance(factory.chat(), GeminiChatAdapter)
    assert isinstance(factory.structured_output(), GeminiStructuredAdapter)
    assert factory.chat() is factory.chat()

    with pytest.raises(ConfigError, match="no soportado"):
        AIAdapterFactory(_settings(ai_chat_provider="desconocido")).chat()
    with pytest.raises(ConfigError, match="no soportado"):
        AIAdapterFactory(_settings(ai_structured_provider="desconocido")).structured_output()


def test_tareas_sincronas_pasan_por_la_fabrica(monkeypatch):
    monkeypatch.setattr("app.ai.legacy_adapter.settings.ai_structured_provider", "desconocido")
    with pytest.raises(AIServiceError) as exc:
        generar_json("pregunta")
    assert exc.value.motivo == "no_configurada"


def test_json_adapter_usa_el_contrato_y_parsea_la_respuesta(monkeypatch):
    adapter = GeminiStructuredAdapter(_settings())

    async def fake_post(payload):
        assert payload["generationConfig"]["maxOutputTokens"] == 100
        assert payload["contents"][0]["parts"][0]["text"] == "pregunta"
        return {"candidates": [{"content": {"parts": [{"text": '{"respuesta":"sí"}'}]}}]}

    monkeypatch.setattr(adapter, "_post_with_retry", fake_post)
    result = asyncio.run(adapter.generate_structured(StructuredRequest("pregunta", max_tokens=100)))
    assert result.data == {"respuesta": "sí"}


def test_json_adapter_rechaza_un_valor_que_no_es_objeto(monkeypatch):
    adapter = GeminiStructuredAdapter(_settings())

    async def fake_post(_payload):
        return {"candidates": [{"content": {"parts": [{"text": "[]"}]}}]}

    monkeypatch.setattr(adapter, "_post_with_retry", fake_post)
    with pytest.raises(InvalidResponseError):
        asyncio.run(adapter.generate_structured(StructuredRequest("pregunta")))


def test_json_invalido_no_expone_contenido_del_proveedor(monkeypatch):
    adapter = GeminiStructuredAdapter(_settings())

    async def fake_post(_payload):
        return {"candidates": [{"content": {"parts": [{"text": "dato privado"}]}}]}

    monkeypatch.setattr(adapter, "_post_with_retry", fake_post)
    with pytest.raises(InvalidResponseError) as exc:
        asyncio.run(adapter.generate_structured(StructuredRequest("pregunta")))
    assert "dato privado" not in str(exc.value)


def test_chat_conserva_la_instruccion_de_sistema(monkeypatch):
    adapter = GeminiChatAdapter(_settings())

    async def fake_post(payload):
        assert payload["systemInstruction"]["parts"] == [{"text": "responde breve"}]
        assert payload["contents"] == [{"role": "user", "parts": [{"text": "hola"}]}]
        return {"candidates": [{"content": {"parts": [{"text": "Hola"}]}}]}

    monkeypatch.setattr(adapter, "_post_with_retry", fake_post)
    request = ChatRequest([ChatMessage("system", "responde breve"), ChatMessage("user", "hola")])
    assert asyncio.run(adapter.chat(request)).content == "Hola"


def test_http_429_se_reporta_como_cuota(monkeypatch):
    adapter = GeminiChatAdapter(_settings())

    class FakeClient:
        async def __aenter__(self):
            return self

        async def __aexit__(self, *_args):
            return False

        async def post(self, *_args, **_kwargs):
            request = httpx.Request("POST", "https://example.invalid")
            return httpx.Response(429, request=request, text="sin cuota")

    monkeypatch.setattr("app.ai.adapters.gemini_adapter.httpx.AsyncClient", lambda **_kwargs: FakeClient())

    async def no_wait(_seconds):
        return None

    monkeypatch.setattr("app.ai.adapters.gemini_adapter.asyncio.sleep", no_wait)
    with pytest.raises(QuotaError):
        asyncio.run(adapter.chat(ChatRequest([ChatMessage("user", "hola")])))
