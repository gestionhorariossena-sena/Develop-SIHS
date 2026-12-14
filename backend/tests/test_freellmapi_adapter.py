"""Contrato HTTP del chat FreeLLMAPI con transporte local simulado."""

import asyncio

import httpx
import pytest

from app.ai.adapters.freellmapi_adapter import FreeLLMAPIChatAdapter
from app.ai.ports import (
    AIAdapterFactory,
    ChatMessage,
    ChatRequest,
    ConfigError,
    ConnectionError,
    CredentialsError,
    InvalidResponseError,
    QuotaError,
    TimeoutError,
)
from app.core.config import Settings


def _adapter(handler, **overrides):
    config = Settings(
        _env_file=None,
        ai_chat_provider="freellmapi",
        freellmapi_base_url="http://localhost:3001/v1",
        freellmapi_api_key="clave-de-prueba",
        freellmapi_chat_model="auto:fast",
        **overrides,
    )
    return FreeLLMAPIChatAdapter(config, transport=httpx.MockTransport(handler))


def _request():
    return ChatRequest([ChatMessage("system", "Responde breve"), ChatMessage("user", "Hola")])


def test_respuesta_correcta_y_limite_de_tokens():
    def handler(request):
        assert request.url.path == "/v1/chat/completions"
        assert request.headers["Authorization"] == "Bearer clave-de-prueba"
        import json
        data = json.loads(request.content)
        assert data["model"] == "auto:fast"
        assert data["max_tokens"] == 512
        assert data["messages"][0] == {"role": "system", "content": "Responde breve"}
        assert "tools" not in data
        return httpx.Response(200, json={"choices": [{"message": {"content": "Hola"}}], "model": "modelo-ruteado", "usage": {"total_tokens": 3}})

    adapter = _adapter(handler)
    assert AIAdapterFactory(adapter._settings).chat().provider_name == "freellmapi"
    response = asyncio.run(adapter.chat(ChatRequest(_request().messages, max_tokens=900)))
    assert (response.content, response.model, response.usage) == ("Hola", "modelo-ruteado", {"total_tokens": 3})


@pytest.mark.parametrize(
    "status,error",
    [(401, CredentialsError), (403, CredentialsError), (429, QuotaError), (503, ConnectionError), (400, InvalidResponseError)],
)
def test_errores_http(status, error):
    adapter = _adapter(lambda _request: httpx.Response(status, text="error sensible"))
    with pytest.raises(error) as exc:
        asyncio.run(adapter.chat(_request()))
    assert "error sensible" not in str(exc.value)


def test_error_de_red_y_timeout():
    for original, esperado in [
        (httpx.ConnectError("falló"), ConnectionError),
        (httpx.ReadTimeout("tardó"), TimeoutError),
    ]:
        def handler(request):
            raise type(original)(str(original), request=request)

        with pytest.raises(esperado):
            asyncio.run(_adapter(handler).chat(_request()))


@pytest.mark.parametrize(
    "body",
    ["no es JSON", '{"choices":[]}', '{"choices":[{"message":{"content":""}}]}'],
)
def test_respuesta_invalida(body):
    adapter = _adapter(lambda _request: httpx.Response(200, text=body))
    with pytest.raises(InvalidResponseError):
        asyncio.run(adapter.chat(_request()))


def test_configuracion_incompleta_no_hace_peticion():
    adapter = _adapter(lambda _request: pytest.fail("No debía contactar al servidor"))
    adapter._settings.freellmapi_api_key = ""
    with pytest.raises(ConfigError):
        asyncio.run(adapter.chat(_request()))
