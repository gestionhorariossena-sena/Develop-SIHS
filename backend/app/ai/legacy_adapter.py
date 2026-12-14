"""Puente síncrono de los casos existentes hacia la fábrica de IA."""

from app.ai.adapters.gemini_adapter import GeminiStructuredAdapter
from app.ai.client import AIServiceError
from app.ai.ports import AIAdapterFactory, PortError
from app.core.config import settings


def generar_json(prompt: str) -> dict:
    try:
        adapter = AIAdapterFactory(settings).structured_output()
    except PortError as exc:
        raise AIServiceError(str(exc), motivo=exc.motivo) from exc
    if not isinstance(adapter, GeminiStructuredAdapter):
        raise AIServiceError("Adaptador JSON síncrono no disponible", motivo="no_configurada")
    return adapter.generate_structured_sync(prompt)
