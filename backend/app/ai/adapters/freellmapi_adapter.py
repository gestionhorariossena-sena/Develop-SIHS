"""Chat OpenAI compatible de FreeLLMAPI, configurado solo desde SIHS."""

from __future__ import annotations

from urllib.parse import urlparse

import httpx

from app.ai.ports import (
    ChatPort,
    ChatRequest,
    ChatResponse,
    ConfigError,
    ConnectionError,
    CredentialsError,
    InvalidResponseError,
    QuotaError,
    TimeoutError,
)
from app.core.config import Settings


class FreeLLMAPIChatAdapter(ChatPort):
    def __init__(self, settings: Settings, *, transport: httpx.AsyncBaseTransport | None = None):
        self._settings = settings
        self._transport = transport

    @property
    def provider_name(self) -> str:
        return "freellmapi"

    @property
    def model_name(self) -> str:
        return self._settings.freellmapi_chat_model

    def _endpoint(self) -> str:
        base = self._settings.freellmapi_base_url.strip().rstrip("/")
        parsed = urlparse(base)
        if not base or parsed.scheme not in ("http", "https") or not parsed.hostname:
            raise ConfigError("FREELLMAPI_BASE_URL debe ser una URL HTTP válida")
        if not self._settings.freellmapi_api_key:
            raise ConfigError("FREELLMAPI_API_KEY no está configurada")
        if not self.model_name.strip():
            raise ConfigError("FREELLMAPI_CHAT_MODEL no está configurado")
        return f"{base}/chat/completions"

    async def chat(self, request: ChatRequest) -> ChatResponse:
        endpoint = self._endpoint()
        if not request.messages or any(m.role not in ("system", "user", "assistant") for m in request.messages):
            raise ConfigError("El chat requiere mensajes con roles system, user o assistant")
        if request.max_tokens is not None and request.max_tokens < 1:
            raise ConfigError("max_tokens debe ser positivo")

        payload = {
            "model": self.model_name,
            "messages": [{"role": m.role, "content": m.content} for m in request.messages],
            "temperature": request.temperature,
            "max_tokens": min(request.max_tokens or 256, 512),
            "stream": False,
        }
        unix_socket = getattr(self._settings, "freellmapi_unix_socket", "")
        transport = self._transport or (httpx.AsyncHTTPTransport(uds=unix_socket) if unix_socket else None)
        try:
            async with httpx.AsyncClient(
                timeout=httpx.Timeout(45.0, connect=10.0),
                transport=transport,
            ) as client:
                async with client.stream("POST",
                    endpoint,
                    headers={"Authorization": f"Bearer {self._settings.freellmapi_api_key}"},
                    json=payload,
                ) as response:
                    status = response.status_code
                    body = bytearray()
                    if status < 400:
                        async for chunk in response.aiter_bytes():
                            body.extend(chunk)
                            if len(body) > 65536:
                                raise InvalidResponseError("FreeLLMAPI devolvió una respuesta demasiado grande")
        except httpx.TimeoutException as exc:
            raise TimeoutError("FreeLLMAPI no respondió a tiempo") from exc
        except httpx.HTTPError as exc:
            raise ConnectionError("No se pudo conectar con FreeLLMAPI") from exc

        if status in (401, 403):
            raise CredentialsError(f"FreeLLMAPI rechazó la clave: HTTP {status}")
        if status == 429:
            raise QuotaError("FreeLLMAPI agotó la cuota: HTTP 429")
        if status >= 500:
            raise ConnectionError(f"FreeLLMAPI no está disponible: HTTP {status}")
        if status >= 400:
            raise InvalidResponseError(f"FreeLLMAPI rechazó la solicitud: HTTP {status}")
        try:
            import json
            data = json.loads(body)
            choice = data["choices"][0]
            content = choice["message"]["content"]
            if not isinstance(content, str) or not content.strip():
                raise ValueError("contenido vacío o no textual")
            model = data.get("model")
            usage = data.get("usage")
            if model is not None and not isinstance(model, str):
                raise ValueError("modelo inválido")
            if usage is not None and not isinstance(usage, dict):
                raise ValueError("uso inválido")
        except (ValueError, TypeError, KeyError, IndexError) as exc:
            raise InvalidResponseError("FreeLLMAPI devolvió una respuesta inválida") from exc
        return ChatResponse(content=content, model=model or self.model_name, usage=usage)
