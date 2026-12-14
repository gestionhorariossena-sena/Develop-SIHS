"""Consulta de evidencia de catálogos para usuarios de gestión."""
import logging
import re
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from sqlalchemy.exc import SQLAlchemyError

from app.ai.ports import AIAdapterFactory, PortError
from app.ai.rag_search import buscar_catalogos, buscar_catalogos_texto
from app.ai.rag_answer import responder_con_fuentes
from app.ai.rag_relaciones import consultar_relacion
from app.ai.consultas_estructuradas import proponer_plan, ejecutar, responder_conversacion
from app.core.config import settings
from app.core.database import get_db
from app.core.supabase_auth import require_lectura_catalogo

router = APIRouter(prefix="/asistente-rag", tags=["asistente-rag"])


class TurnoConversacion(BaseModel):
    rol: Literal['usuario', 'asistente']
    contenido: str = Field(min_length=1, max_length=1000)


class Consulta(BaseModel):
    pregunta: str = Field(min_length=1, max_length=2000)
    historial: list[TurnoConversacion] = Field(default_factory=list, max_length=6)


def _fuentes_sin_chat(fuentes):
    return {"respuesta": "El proveedor de IA no está disponible; se muestran registros relacionados para revisión, sin una respuesta generada.",
            "resultados": [dict(fuente, referencia=i) for i, fuente in enumerate(fuentes, 1)]}


@router.post("/buscar")
async def buscar(data: Consulta, db: Session = Depends(get_db),
                 usuario=Depends(require_lectura_catalogo)):
    pregunta = data.pregunta.strip()
    if not pregunta:
        raise HTTPException(status_code=422, detail="Escribe una consulta")
    try:
        if settings.ai_embeddings_provider:
            resultados = await buscar_catalogos(db, AIAdapterFactory(settings).embeddings(), pregunta)
        else:
            resultados = buscar_catalogos_texto(db, pregunta)
    except PortError as exc:
        logging.getLogger(__name__).warning("Búsqueda RAG no disponible: %s", exc.motivo)
        raise HTTPException(status_code=503, detail="La búsqueda no está disponible. Revisa la configuración del servidor.") from exc
    return {"resultados": resultados}


@router.post("/preguntar")
async def preguntar(data: Consulta, db: Session = Depends(get_db),
                    usuario=Depends(require_lectura_catalogo)):
    pregunta = data.pregunta.strip()
    if not pregunta:
        raise HTTPException(status_code=422, detail="Escribe una consulta")
    saludo = re.sub(r"[^\w\s]", "", pregunta.casefold()).strip()
    if saludo in {"hola", "buenos dias", "buenos días", "buenas tardes", "buenas noches", "buenas", "hola asistente"}:
        return {"respuesta": "¡Hola! Puedo ayudarte a consultar programas, competencias, resultados, fichas y trimestres. Por ejemplo: ¿cuántos programas hay?", "resultados": []}
    try:
        if settings.ai_consultas_database_url:
            try:
                plan = await proponer_plan(AIAdapterFactory(settings).chat(), pregunta,
                                           [turno.model_dump() for turno in data.historial])
            except PortError as exc:
                if exc.motivo not in {"cuota", "timeout", "conexion"} or not settings.ai_embeddings_provider:
                    raise
                fuentes = await buscar_catalogos(db, AIAdapterFactory(settings).embeddings(), pregunta)
                return _fuentes_sin_chat(fuentes)
            if plan is None:
                if settings.ai_embeddings_provider:
                    fabrica = AIAdapterFactory(settings)
                    fuentes = await buscar_catalogos(db, fabrica.embeddings(), pregunta)
                    try:
                        return await responder_con_fuentes(fabrica.chat(), pregunta, fuentes)
                    except PortError as exc:
                        if exc.motivo not in {"cuota", "timeout", "conexion"}:
                            raise
                        return _fuentes_sin_chat(fuentes)
                return {"respuesta": "No puedo resolver esa pregunta con los datos y reglas disponibles.", "resultados": []}
            if plan == "conversacion":
                return await responder_conversacion(AIAdapterFactory(settings).chat(), pregunta,
                                                     [turno.model_dump() for turno in data.historial])
            return ejecutar(plan)
        relacion = consultar_relacion(db, pregunta)
        if relacion is not None:
            return relacion
        fabrica = AIAdapterFactory(settings)
        if settings.ai_embeddings_provider:
            fuentes = await buscar_catalogos(db, fabrica.embeddings(), pregunta)
        else:
            fuentes = buscar_catalogos_texto(db, pregunta)
        return await responder_con_fuentes(fabrica.chat(), pregunta, fuentes)
    except PortError as exc:
        logging.getLogger(__name__).warning("Asistente RAG no disponible: %s", exc.motivo)
        if exc.motivo == "cuota":
            raise HTTPException(status_code=503, detail="El proveedor de IA agotó su cuota. Intenta más tarde.") from exc
        if exc.motivo == "timeout":
            raise HTTPException(status_code=503, detail="El proveedor de IA tardó demasiado en responder. Intenta nuevamente.") from exc
        raise HTTPException(status_code=503, detail="El asistente no está disponible. Revisa la configuración del servidor.") from exc
    except SQLAlchemyError as exc:
        logging.getLogger(__name__).warning("Base de consultas no disponible: %s", type(exc).__name__)
        raise HTTPException(status_code=503, detail="No se pudo consultar la base autorizada.") from exc
