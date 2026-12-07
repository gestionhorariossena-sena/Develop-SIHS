"""Paquete IA de SIHS.

Estructura:
- ports.py: Interfaces (puertos) independientes del proveedor
- adapters/: Implementaciones por proveedor (Gemini, FreeLLMAPI, etc.)
- client.py: Cliente legacy Gemini (se mantiene para compatibilidad temporal)
- tasks/: Casos de uso específicos (clasificar, resumir, preguntar)
- schemas.py: Modelos Pydantic de validación de respuestas
- prompts.py: Prompts centralizados
"""

from app.ai.ports import (
    ChatMessage,
    ChatPort,
    ChatRequest,
    ChatResponse,
    ConfigError,
    ConnectionError,
    CredentialsError,
    EmbeddingsPort,
    EmbeddingsRequest,
    EmbeddingsResponse,
    InvalidResponseError,
    PortError,
    QuotaError,
    RetrievalPort,
    RetrievalRequest,
    RetrievalResponse,
    RetrievalResult,
    StructuredOutputPort,
    StructuredRequest,
    StructuredResponse,
    TimeoutError,
    AIAdapterFactory,
)

from app.ai.schemas import (
    ClasificacionColumna,
    ClasificacionColumnas,
    RespuestaPreguntaHorario,
    ResumenAuditoriaIA,
)

__all__ = [
    # Puertos
    "ChatMessage",
    "ChatPort",
    "ChatRequest",
    "ChatResponse",
    "StructuredOutputPort",
    "StructuredRequest",
    "StructuredResponse",
    "EmbeddingsPort",
    "EmbeddingsRequest",
    "EmbeddingsResponse",
    "RetrievalPort",
    "RetrievalRequest",
    "RetrievalResponse",
    "RetrievalResult",
    "AIAdapterFactory",
    # Errores
    "PortError",
    "ConfigError",
    "QuotaError",
    "TimeoutError",
    "ConnectionError",
    "CredentialsError",
    "InvalidResponseError",
    # Schemas
    "ClasificacionColumna",
    "ClasificacionColumnas",
    "RespuestaPreguntaHorario",
    "ResumenAuditoriaIA",
]
