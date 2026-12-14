"""Adaptador Gemini para los puertos de IA.

Encapsula el cliente Gemini existente (app/ai/client.py + tasks/)
como implementación de ChatPort y StructuredOutputPort.

Mantiene los tres usos actuales operativos:
- Clasificar columnas de Excel (StructuredOutputPort)
- Resumir auditoría de cruces (StructuredOutputPort)
- Responder pregunta puntual (StructuredOutputPort)
- Futuro: Chat general (ChatPort)
"""

from __future__ import annotations

import json
import logging
import asyncio
from typing import Any

import httpx

from app.ai.client import _ESTADOS_REINTENTABLES, _ESPERA_REINTENTO, generar_json
from app.ai.ports import (
    ChatPort,
    ChatRequest,
    ChatResponse,
    ConfigError,
    ConnectionError,
    CredentialsError,
    InvalidResponseError,
    PortError,
    QuotaError,
    StructuredOutputPort,
    StructuredRequest,
    StructuredResponse,
    TimeoutError,
)
from app.core.config import Settings

logger = logging.getLogger(__name__)

_MODELO = "gemini-3.5-flash-lite"
_URL = f"https://generativelanguage.googleapis.com/v1beta/models/{_MODELO}:generateContent"

# Timeouts del cliente original (medidos en vivo con hoja PE-04 real)
_TIMEOUT_CONEXION = 10.0
_TIMEOUT_LECTURA = 90.0


def _convert_port_error(exc: httpx.HTTPError) -> PortError:
    """Convierte excepciones de httpx a PortError."""
    if isinstance(exc, httpx.TimeoutException):
        return TimeoutError(f"Timeout: {exc}")
    elif isinstance(exc, httpx.HTTPStatusError):
        status = exc.response.status_code
        if status in (401, 403):
            return CredentialsError(f"Gemini rechazó las credenciales: HTTP {status}")
        elif status == 429:
            return QuotaError(f"Gemini agotó la cuota: HTTP {status}")
        elif status >= 500:
            return ConnectionError(f"Gemini no está disponible: HTTP {status}")
        else:
            return InvalidResponseError(f"Gemini rechazó la solicitud: HTTP {status}")
    elif isinstance(exc, httpx.HTTPError):
        return ConnectionError(f"Error de conexión: {exc}")


class GeminiBaseAdapter:
    """Base compartida para adaptadores Gemini."""

    def __init__(self, settings: Settings):
        self._settings = settings
        self._api_key = settings.gemini_api_key

    @property
    def provider_name(self) -> str:
        return "gemini"

    @property
    def model_name(self) -> str:
        return _MODELO

    def _validate_config(self) -> None:
        if not self._api_key:
            raise ConfigError("GEMINI_API_KEY no está configurada")

    def _build_headers(self) -> dict[str, str]:
        return {
            "x-goog-api-key": self._api_key,
            "Content-Type": "application/json",
        }

    async def _post_with_retry(self, payload: dict[str, Any]) -> dict[str, Any]:
        """Ejecuta POST a Gemini con reintento para errores transitorios."""
        self._validate_config()

        intentos = 2
        ultimo_error: Exception | None = None

        for intento in range(1, intentos + 1):
            try:
                async with httpx.AsyncClient(
                    timeout=httpx.Timeout(_TIMEOUT_LECTURA, connect=_TIMEOUT_CONEXION)
                ) as client:
                    respuesta = await client.post(
                        _URL,
                        headers=self._build_headers(),
                        json=payload,
                    )
                    respuesta.raise_for_status()
                    try:
                        return respuesta.json()
                    except ValueError as exc:
                        raise InvalidResponseError("Gemini devolvió un cuerpo no JSON") from exc

            except httpx.TimeoutException as exc:
                raise TimeoutError(f"Gemini no respondió en {_TIMEOUT_LECTURA:.0f} segundos") from exc

            except httpx.HTTPStatusError as exc:
                estado = exc.response.status_code
                ultimo_error = exc
                if estado in _ESTADOS_REINTENTABLES and intento < intentos:
                    logger.warning("Gemini respondió %s, reintentando una vez.", estado)
                    await asyncio.sleep(_ESPERA_REINTENTO)
                    continue
                # No reintentable o último intento: mapear y lanzar
                raise _convert_port_error(exc) from exc

            except httpx.HTTPError as exc:
                ultimo_error = exc
                if intento < intentos:
                    logger.warning("No se pudo contactar a Gemini (%s), reintentando una vez.", exc)
                    await asyncio.sleep(_ESPERA_REINTENTO)
                    continue
                raise _convert_port_error(exc) from exc

        # Si llegamos aquí, todos los intentos fallaron
        raise ConnectionError(f"No se pudo contactar a Gemini: {ultimo_error}")


class GeminiStructuredAdapter(GeminiBaseAdapter, StructuredOutputPort):
    """Adaptador para salida JSON estructurado validado (clasificar, resumir, preguntar)."""

    def generate_structured_sync(self, prompt: str) -> dict[str, Any]:
        """Puente para los tres usos síncronos existentes y sus errores públicos."""
        return generar_json(prompt, self._settings)

    async def generate_structured(self, request: StructuredRequest) -> StructuredResponse:
        # La validación de negocio permanece en las tareas con Pydantic.

        payload = {
            "contents": [{"parts": [{"text": request.prompt}]}],
            "generationConfig": {
                "responseMimeType": "application/json",
                "temperature": request.temperature,
            },
        }

        if request.max_tokens:
            payload["generationConfig"]["maxOutputTokens"] = request.max_tokens

        cuerpo = await self._post_with_retry(payload)

        try:
            texto = cuerpo["candidates"][0]["content"]["parts"][0]["text"]
        except (KeyError, IndexError, TypeError) as exc:
            raise InvalidResponseError("Respuesta inesperada de Gemini") from exc

        try:
            data = json.loads(texto)
        except (json.JSONDecodeError, TypeError) as exc:
            raise InvalidResponseError("Gemini no devolvió JSON válido") from exc
        if not isinstance(data, dict):
            raise InvalidResponseError("Gemini devolvió JSON que no es un objeto")

        return StructuredResponse(
            data=data,
            usage=cuerpo.get("usageMetadata"),
            model=self.model_name,
        )


class GeminiChatAdapter(GeminiBaseAdapter, ChatPort):
    """Adaptador para chat (texto libre). Para uso futuro en el chat general."""

    async def chat(self, request: ChatRequest) -> ChatResponse:
        # Gemini requiere systemInstruction para el mensaje de sistema.
        contents = []
        system_parts = []
        for msg in request.messages:
            if msg.role == "system":
                system_parts.append({"text": msg.content})
                continue
            if msg.role not in ("user", "assistant"):
                raise ConfigError(f"Rol de mensaje no soportado: {msg.role}")
            role = "user" if msg.role == "user" else "model"
            contents.append({"role": role, "parts": [{"text": msg.content}]})
        if not contents:
            raise ConfigError("El chat requiere al menos un mensaje de usuario")

        payload = {
            "contents": contents,
            "generationConfig": {
                "temperature": request.temperature,
            },
        }
        if system_parts:
            payload["systemInstruction"] = {"parts": system_parts}

        if request.max_tokens:
            payload["generationConfig"]["maxOutputTokens"] = request.max_tokens

        cuerpo = await self._post_with_retry(payload)

        try:
            texto = cuerpo["candidates"][0]["content"]["parts"][0]["text"]
        except (KeyError, IndexError, TypeError) as exc:
            raise InvalidResponseError("Respuesta inesperada de Gemini") from exc

        return ChatResponse(
            content=texto,
            usage=cuerpo.get("usageMetadata"),
            model=self.model_name,
        )
