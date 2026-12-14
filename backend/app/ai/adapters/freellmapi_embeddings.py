"""Embeddings OpenAI compatibles, con familia y dimensión explícitas."""
import json
import math
from urllib.parse import urlparse

import httpx

from app.ai.ports import (
    ConfigError, ConnectionError, CredentialsError, EmbeddingsPort,
    EmbeddingsRequest, EmbeddingsResponse, InvalidResponseError, QuotaError,
    TimeoutError,
)


class FreeLLMAPIEmbeddingsAdapter(EmbeddingsPort):
    def __init__(self, settings, *, transport=None):
        self._settings = settings
        self._transport = transport

    @property
    def provider_name(self):
        return "freellmapi"

    @property
    def model_name(self):
        return self._settings.ai_embeddings_model

    @property
    def dimensions(self):
        return self._settings.ai_embeddings_dimensions

    async def embed(self, request: EmbeddingsRequest) -> EmbeddingsResponse:
        base = self._settings.freellmapi_base_url.strip().rstrip("/")
        parsed = urlparse(base)
        if (parsed.scheme not in ("http", "https") or not parsed.hostname
                or not self._settings.freellmapi_api_key or not self.model_name.strip()
                or self.model_name.lower().startswith("auto") or self.dimensions <= 0):
            raise ConfigError("Configure URL, clave, modelo fijo y dimensión de embeddings")
        if request.model and request.model != self.model_name:
            raise ConfigError("El modelo solicitado no coincide con el modelo del índice")
        if not request.texts or len(request.texts) > 32 or any(
            not isinstance(text, str) or not text.strip() or len(text) > 12000
            for text in request.texts
        ):
            raise ConfigError("El lote debe contener entre 1 y 32 textos no vacíos de hasta 12000 caracteres")
        body = bytearray()
        try:
            async with httpx.AsyncClient(timeout=httpx.Timeout(45, connect=10), transport=self._transport) as client:
                async with client.stream("POST", f"{base}/embeddings", headers={
                    "Authorization": f"Bearer {self._settings.freellmapi_api_key}"
                }, json={"model": self.model_name, "input": request.texts}) as response:
                    status = response.status_code
                    if status < 400:
                        async for chunk in response.aiter_bytes():
                            body.extend(chunk)
                            if len(body) > 4_000_000:
                                raise InvalidResponseError("Respuesta de embeddings demasiado grande")
        except httpx.TimeoutException as exc:
            raise TimeoutError("El proveedor de embeddings no respondió a tiempo") from exc
        except httpx.HTTPError as exc:
            raise ConnectionError("No se pudo conectar al proveedor de embeddings") from exc
        if status in (401, 403):
            raise CredentialsError("Credenciales de embeddings rechazadas")
        if status == 429:
            raise QuotaError("Cuota de embeddings agotada")
        if status >= 500:
            raise ConnectionError("Proveedor de embeddings no disponible")
        if status >= 400:
            raise InvalidResponseError("Solicitud de embeddings rechazada")
        try:
            data = json.loads(body)
            rows = data["data"]
            if not isinstance(rows, list) or len(rows) != len(request.texts):
                raise ValueError("cantidad incorrecta")
            vectors = [None] * len(rows)
            for row in rows:
                index, vector = row["index"], row["embedding"]
                if (type(index) is not int or index < 0 or index >= len(rows) or vectors[index] is not None
                    or not isinstance(vector, list) or len(vector) != self.dimensions
                    or any(type(v) not in (int, float) or not math.isfinite(v) for v in vector)):
                    raise ValueError("vector inválido")
                vectors[index] = vector
            returned_model = data.get("model")
            if returned_model is not None and returned_model != self.model_name:
                raise ValueError("modelo incompatible")
            usage = data.get("usage")
            if usage is not None and not isinstance(usage, dict):
                raise ValueError("uso inválido")
        except (ValueError, TypeError, KeyError, IndexError) as exc:
            raise InvalidResponseError("Respuesta de embeddings inválida o incompatible") from exc
        return EmbeddingsResponse(vectors=vectors, dimensions=self.dimensions, model=self.model_name, usage=usage)
