"""Embeddings locales mediante la API de Ollama, independiente del chat."""
import math
from urllib.parse import urlparse

import httpx

from app.ai.ports import (ConfigError, ConnectionError, EmbeddingsPort,
                          EmbeddingsResponse, InvalidResponseError, TimeoutError)


class OllamaEmbeddingsAdapter(EmbeddingsPort):
    def __init__(self, settings, *, transport=None):
        self._settings = settings
        self._transport = transport

    @property
    def provider_name(self):
        return "ollama"

    @property
    def model_name(self):
        return self._settings.ai_embeddings_model

    @property
    def dimensions(self):
        return self._settings.ai_embeddings_dimensions

    async def embed(self, request):
        base = self._settings.ai_embeddings_base_url.rstrip("/")
        url = urlparse(base)
        if (url.scheme not in ("http", "https") or not url.hostname or
                not self.model_name or self.dimensions <= 0 or
                (request.model and request.model != self.model_name)):
            raise ConfigError("Configure URL, modelo fijo y dimensión de embeddings")
        if not request.texts or len(request.texts) > 32 or any(
                not isinstance(t, str) or not t.strip() or len(t) > 12000 for t in request.texts):
            raise ConfigError("El lote debe contener entre 1 y 32 textos válidos")
        try:
            socket = getattr(self._settings, "ai_embeddings_unix_socket", "")
            transport = self._transport or (httpx.AsyncHTTPTransport(uds=socket) if socket else None)
            async with httpx.AsyncClient(timeout=httpx.Timeout(120, connect=10), transport=transport) as client:
                response = await client.post(base + "/api/embed", json={
                    "model": self.model_name, "input": request.texts, "truncate": False,
                })
                response.raise_for_status()
                data = response.json()
        except httpx.TimeoutException as exc:
            raise TimeoutError("Ollama no respondió a tiempo") from exc
        except httpx.HTTPError as exc:
            raise ConnectionError("No se pudo obtener embeddings de Ollama") from exc
        except ValueError as exc:
            raise InvalidResponseError("Respuesta de Ollama inválida") from exc
        vectors = data.get("embeddings") if isinstance(data, dict) else None
        if (not isinstance(vectors, list) or len(vectors) != len(request.texts) or
                any(not isinstance(v, list) or len(v) != self.dimensions or
                    any(type(x) not in (int, float) or not math.isfinite(x) for x in v)
                    for v in vectors)):
            raise InvalidResponseError("Vectores de Ollama inválidos o incompatibles")
        return EmbeddingsResponse(vectors=vectors, dimensions=self.dimensions, model=self.model_name)
