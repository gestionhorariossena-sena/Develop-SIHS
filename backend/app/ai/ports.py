"""Puertos de IA (interfaces) para desacoplar proveedores.

Arquitectura de puertos y adaptadores: el backend define contratos
pequeños (puertos) y cada proveedor implementa un adaptador.
El servicio selecciona el adaptador por configuración.

Cumple: [[02-arquitectura-asistente|arquitectura]] — tabla de puertos.
"""

from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Any


# =====================================================================
# Tipos de error normalizados (independientes del proveedor)
# =====================================================================

@dataclass(frozen=True)
class PortError(Exception):
    """Error base de cualquier puerto de IA."""
    mensaje: str
    motivo: str  # "no_configurada" | "cuota" | "timeout" | "conexion" | "credenciales" | "respuesta_invalida" | "desconocido"

    def __str__(self) -> str:
        return f"{self.motivo}: {self.mensaje}"


class ConfigError(PortError):
    """Falta configuración (API key, endpoint, etc.)."""
    def __init__(self, mensaje: str = "Proveedor no configurado"):
        super().__init__(mensaje, motivo="no_configurada")


class QuotaError(PortError):
    """Cuota agotada (429, rate limit)."""
    def __init__(self, mensaje: str = "Cuota agotada"):
        super().__init__(mensaje, motivo="cuota")


class TimeoutError(PortError):
    """Timeout de lectura/conexión."""
    def __init__(self, mensaje: str = "Timeout"):
        super().__init__(mensaje, motivo="timeout")


class ConnectionError(PortError):
    """Error de red, DNS, proveedor caído."""
    def __init__(self, mensaje: str = "Error de conexión"):
        super().__init__(mensaje, motivo="conexion")


class CredentialsError(PortError):
    """Credenciales inválidas/rechazadas (401, 403)."""
    def __init__(self, mensaje: str = "Credenciales rechazadas"):
        super().__init__(mensaje, motivo="credenciales")


class InvalidResponseError(PortError):
    """Respuesta que no cumple el contrato esperado (no JSON, schema inválido)."""
    def __init__(self, mensaje: str = "Respuesta inválida"):
        super().__init__(mensaje, motivo="respuesta_invalida")


# =====================================================================
# Puerto: Chat (generación de texto libre con contexto)
# =====================================================================

@dataclass(frozen=True)
class ChatMessage:
    role: str  # "system" | "user" | "assistant"
    content: str


@dataclass(frozen=True)
class ChatRequest:
    messages: list[ChatMessage]
    temperature: float = 0.0
    max_tokens: int | None = None
    # Metadatos para logging/observabilidad (no van al proveedor)
    task_name: str = ""
    user_id: str | None = None


@dataclass(frozen=True)
class ChatResponse:
    content: str
    # Metadatos de uso (tokens, latencia, modelo) — opcionales según proveedor
    usage: dict[str, Any] | None = None
    model: str | None = None


class ChatPort(ABC):
    """Puerto para generación de chat (texto libre)."""

    @abstractmethod
    async def chat(self, request: ChatRequest) -> ChatResponse:
        """Genera una respuesta de chat."""
        ...

    @property
    @abstractmethod
    def provider_name(self) -> str:
        """Nombre identificador del proveedor (ej. 'gemini', 'freellmapi')."""
        ...

    @property
    @abstractmethod
    def model_name(self) -> str:
        """Nombre del modelo en uso (ej. 'gemini-3.5-flash-lite')."""
        ...


# =====================================================================
# Puerto: Salida estructurada (JSON validado contra schema)
# =====================================================================

@dataclass(frozen=True)
class StructuredRequest:
    prompt: str
    temperature: float = 0.0
    max_tokens: int | None = None
    task_name: str = ""
    user_id: str | None = None


@dataclass(frozen=True)
class StructuredResponse:
    data: dict[str, Any]  # JSON parseado; la tarea valida el esquema de negocio.
    usage: dict[str, Any] | None = None
    model: str | None = None


class StructuredOutputPort(ABC):
    """Puerto para generación de JSON parseado; valida la tarea llamadora."""

    @abstractmethod
    async def generate_structured(self, request: StructuredRequest) -> StructuredResponse:
        """Genera y valida JSON contra el schema dado."""
        ...

    @property
    @abstractmethod
    def provider_name(self) -> str:
        ...

    @property
    @abstractmethod
    def model_name(self) -> str:
        ...


# =====================================================================
# Puerto: Embeddings (vectorización de texto)
# =====================================================================

@dataclass(frozen=True)
class EmbeddingsRequest:
    texts: list[str]
    # Identificador de la familia de embeddings (ej. "text-embedding-3-small")
    # El adaptador valida que coincida con su configuración.
    model: str | None = None
    task_name: str = ""


@dataclass(frozen=True)
class EmbeddingsResponse:
    vectors: list[list[float]]  # Una lista por texto de entrada, mismo orden
    dimensions: int
    model: str
    usage: dict[str, Any] | None = None


class EmbeddingsPort(ABC):
    """Puerto para generación de embeddings."""

    @abstractmethod
    async def embed(self, request: EmbeddingsRequest) -> EmbeddingsResponse:
        """Vectoriza los textos dados."""
        ...

    @property
    @abstractmethod
    def provider_name(self) -> str:
        ...

    @property
    @abstractmethod
    def model_name(self) -> str:
        """Familia de embeddings fija que usa este adaptador."""
        ...

    @property
    @abstractmethod
    def dimensions(self) -> int:
        """Dimensión de los vectores que produce este adaptador."""
        ...


# =====================================================================
# Puerto: Recuperación (SQL + vectorial con permisos)
# =====================================================================

@dataclass(frozen=True)
class RetrievalRequest:
    query: str
    # Filtros de acceso (rol, usuario, ficha, etc.) — el adaptador los aplica
    filters: dict[str, Any] | None = None
    # Límite de resultados
    limit: int = 10
    # Si true, incluye búsqueda semántica (requiere índice vectorial)
    use_semantic: bool = False
    task_name: str = ""


@dataclass(frozen=True)
class RetrievalResult:
    # ID de origen en la tabla fuente (para cita/trazabilidad)
    source_id: str
    # Tabla de origen
    source_table: str
    # Texto recuperado (para pasar al LLM como contexto)
    content: str
    # Metadatos adicionales (columnas relevantes)
    metadata: dict[str, Any]
    # Score de similitud (si use_semantic=True)
    score: float | None = None


@dataclass(frozen=True)
class RetrievalResponse:
    results: list[RetrievalResult]
    # Info de diagnóstico
    query_time_ms: float
    used_semantic: bool


class RetrievalPort(ABC):
    """Puerto para recuperación híbrida (SQL + vectorial) con permisos."""

    @abstractmethod
    async def retrieve(self, request: RetrievalRequest) -> RetrievalResponse:
        """Recupera evidencia relevante aplicando filtros de acceso."""
        ...

    @property
    @abstractmethod
    def provider_name(self) -> str:
        ...


# =====================================================================
# Fábrica de adaptadores (selección por configuración)
# =====================================================================

class AIAdapterFactory:
    """Fábrica que provee adaptadores según configuración del backend.

    Uso típico en servicios:
        factory = AIAdapterFactory(settings)
        chat = factory.chat()
        structured = factory.structured_output()
        embeddings = factory.embeddings()
        retrieval = factory.retrieval()
    """

    def __init__(self, settings):
        self._settings = settings
        self._chat_adapter: ChatPort | None = None
        self._structured_adapter: StructuredOutputPort | None = None
        self._embeddings_adapter: EmbeddingsPort | None = None
        self._retrieval_adapter: RetrievalPort | None = None

    def chat(self) -> ChatPort:
        if self._chat_adapter is None:
            self._chat_adapter = self._create_chat_adapter()
        return self._chat_adapter

    def structured_output(self) -> StructuredOutputPort:
        if self._structured_adapter is None:
            self._structured_adapter = self._create_structured_adapter()
        return self._structured_adapter

    def embeddings(self) -> EmbeddingsPort:
        if self._embeddings_adapter is None:
            self._embeddings_adapter = self._create_embeddings_adapter()
        return self._embeddings_adapter

    def retrieval(self) -> RetrievalPort:
        if self._retrieval_adapter is None:
            self._retrieval_adapter = self._create_retrieval_adapter()
        return self._retrieval_adapter

    # ---- Creación de adaptadores (extensible para nuevos proveedores) ----

    def _create_chat_adapter(self) -> ChatPort:
        provider = self._settings.ai_chat_provider
        if provider == "gemini":
            from app.ai.adapters.gemini_adapter import GeminiChatAdapter
            return GeminiChatAdapter(self._settings)
        if provider == "freellmapi":
            from app.ai.adapters.freellmapi_adapter import FreeLLMAPIChatAdapter
            return FreeLLMAPIChatAdapter(self._settings)
        raise ConfigError(f"Proveedor de chat no soportado: {provider}")

    def _create_structured_adapter(self) -> StructuredOutputPort:
        provider = self._settings.ai_structured_provider
        if provider != "gemini":
            raise ConfigError(f"Proveedor de JSON no soportado: {provider}")
        from app.ai.adapters.gemini_adapter import GeminiStructuredAdapter
        return GeminiStructuredAdapter(self._settings)

    def _create_embeddings_adapter(self) -> EmbeddingsPort:
        if self._settings.ai_embeddings_provider == "ollama":
            from app.ai.adapters.ollama_embeddings import OllamaEmbeddingsAdapter
            return OllamaEmbeddingsAdapter(self._settings)
        if self._settings.ai_embeddings_provider == "freellmapi":
            from app.ai.adapters.freellmapi_embeddings import FreeLLMAPIEmbeddingsAdapter
            return FreeLLMAPIEmbeddingsAdapter(self._settings)
        raise ConfigError("Proveedor de embeddings no configurado o no soportado")

    def _create_retrieval_adapter(self) -> RetrievalPort:
        # TODO: Implementar cuando se cree el almacenamiento vectorial (Tarea 06-08)
        raise NotImplementedError("Retrieval adapter not configured yet. See Tareas 06-08.")
