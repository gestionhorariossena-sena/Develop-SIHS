"""Ejecutar desde backend: python -m scripts.indexar_rag [fuente ...]."""
import argparse
import asyncio

# Registrar relaciones ORM también cuando se ejecuta fuera de la aplicación web.
from app.models import (  # noqa: F401
    actividades_aprendizaje, ambiente, asistencia, auditoria, competencia_formacion,
    coordinacion, dia_semana, especialidad, ficha, ficha_usuario, guia, horario,
    horario_guardado, jornada, lote_importacion_instructor, notificacion, programa,
    publicacion_programada, resultado_aprendizaje, rol, sede, solicitud_acceso,
    trimestre, usuario, usuario_especialidad, usuario_rol, worker_publicacion,
)
from app.ai.ports import AIAdapterFactory
from app.ai.rag_index import FUENTES, indexar_fuente
from app.core.config import settings
from app.core.database import SessionLocal


async def main():
    parser = argparse.ArgumentParser(description="Sincroniza los catálogos del índice RAG")
    parser.add_argument("fuentes", nargs="*", choices=list(FUENTES), help="Por defecto, todos los catálogos")
    args = parser.parse_args()
    proveedor = AIAdapterFactory(settings).embeddings()
    for fuente in args.fuentes or FUENTES:
        with SessionLocal() as db:
            try:
                resultado = await indexar_fuente(db, proveedor, fuente)
                db.commit()
            except Exception:
                db.rollback()
                raise
        print(resultado)


if __name__ == "__main__":
    asyncio.run(main())
