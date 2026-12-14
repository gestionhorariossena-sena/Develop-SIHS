import asyncio

import httpx
import pytest

from app.ai.adapters.freellmapi_embeddings import FreeLLMAPIEmbeddingsAdapter
from app.ai.ports import AIAdapterFactory, ConfigError, EmbeddingsRequest, InvalidResponseError, QuotaError
from app.core.config import Settings


def adapter(handler):
    settings = Settings(_env_file=None, ai_embeddings_provider="freellmapi",
                        ai_embeddings_model="modelo-fijo", ai_embeddings_dimensions=2,
                        freellmapi_base_url="http://localhost:3001/v1", freellmapi_api_key="prueba")
    return FreeLLMAPIEmbeddingsAdapter(settings, transport=httpx.MockTransport(handler))


def test_embeddings_preserva_orden_y_modelo():
    def handler(request):
        assert request.url.path == "/v1/embeddings"
        return httpx.Response(200, json={"model": "modelo-fijo", "data": [
            {"index": 1, "embedding": [0.3, 0.4]}, {"index": 0, "embedding": [0.1, 0.2]}]})
    instance = adapter(handler)
    assert AIAdapterFactory(instance._settings).embeddings().model_name == "modelo-fijo"
    result = asyncio.run(instance.embed(EmbeddingsRequest(["uno", "dos"])))
    assert result.vectors == [[0.1, 0.2], [0.3, 0.4]]


@pytest.mark.parametrize("rows", [
    [], [{"index": 0, "embedding": [1]}],
    [{"index": 0, "embedding": [1, None]}],
    [{"index": 1, "embedding": [1, 2]}],
])
def test_rechaza_vectores_invalidos(rows):
    instance = adapter(lambda _: httpx.Response(200, json={"data": rows}))
    with pytest.raises(InvalidResponseError):
        asyncio.run(instance.embed(EmbeddingsRequest(["uno"])))


def test_rechaza_modelo_distinto_y_cuota():
    instance = adapter(lambda _: httpx.Response(429))
    with pytest.raises(ConfigError):
        asyncio.run(instance.embed(EmbeddingsRequest(["uno"], model="otro")))
    with pytest.raises(QuotaError):
        asyncio.run(instance.embed(EmbeddingsRequest(["uno"])))
