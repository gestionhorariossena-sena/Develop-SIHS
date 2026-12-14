"""Indexación explícita de catálogos; no expone consultas al usuario."""
import hashlib
import json
from typing import NamedTuple

from sqlalchemy import select, text

from app.models.ambiente import Ambiente
from app.models.actividades_aprendizaje import ActividadAprendizaje
from app.models.competencia_formacion import CompetenciaFormacion
from app.models.especialidad import Especialidad
from app.models.programa import Programa
from app.models.resultado_aprendizaje import ResultadoAprendizaje
from app.models.sede import Sede
from app.ai.ports import EmbeddingsRequest, InvalidResponseError


# Columnas expresamente autorizadas para indexar. No incluye datos personales,
# mensajes, asistencia ni información de acceso restringido por usuario.
FUENTES = {
    "programas": (Programa.idPrograma, [Programa.codigoPrograma, Programa.nombrePrograma, Programa.nivelFormacion]),
    "competencias_formacion": (CompetenciaFormacion.idCompetencia, [CompetenciaFormacion.codigo, CompetenciaFormacion.descripcion]),
    "resultados_aprendizaje": (ResultadoAprendizaje.idResultado, [ResultadoAprendizaje.codigo, ResultadoAprendizaje.descripcion]),
    "actividades_aprendizaje": (ActividadAprendizaje.idActividad, [ActividadAprendizaje.codigo, ActividadAprendizaje.descripcion, ActividadAprendizaje.tipoActividad]),
    "especialidades": (Especialidad.idEspecialidad, [Especialidad.nombre, Especialidad.descripcion]),
    "ambientes": (Ambiente.id, [Ambiente.nombre, Ambiente.numero_ambiente, Ambiente.especialidad_sala]),
    "sedes": (Sede.id, [Sede.nombre, Sede.direccion]),
}


class Documento(NamedTuple):
    id_origen: str
    contenido: str
    huella: str


def _preparar_documentos(filas) -> list[Documento]:
    documentos = []
    for fila in filas:
        partes = []
        for valor in fila[1:]:
            if valor is not None and (texto := str(valor).strip()):
                partes.append(texto)
        if partes:
            contenido = " | ".join(partes)
            huella = hashlib.sha256(contenido.encode("utf-8")).hexdigest()
            documentos.append(Documento(str(fila[0]), contenido, huella))
    return documentos


def _leer_existentes(db, fuente: str, proveedor) -> dict[str, str]:
    filas = db.execute(text("""
        select id_origen, contenido_hash, dimension from sihs_private.rag_documentos
        where tabla_origen = :fuente and modelo = :modelo
    """), {"fuente": fuente, "modelo": proveedor.model_name}).all()
    if any(dimension != proveedor.dimensions for _, _, dimension in filas):
        raise InvalidResponseError("El índice contiene dimensiones incompatibles para este modelo")
    return {id_origen: huella for id_origen, huella, _ in filas}


async def _indexar_lote(db, proveedor, fuente: str, documentos: list[Documento]) -> None:
    respuesta = await proveedor.embed(EmbeddingsRequest([documento.contenido for documento in documentos]))
    if (respuesta.model != proveedor.model_name
            or respuesta.dimensions != proveedor.dimensions
            or len(respuesta.vectors) != len(documentos)):
        raise InvalidResponseError("El proveedor devolvió un lote incompatible")

    for documento, vector in zip(documentos, respuesta.vectors):
        db.execute(text("""
            insert into sihs_private.rag_documentos
                (tabla_origen, id_origen, contenido, contenido_hash, modelo, dimension, embedding)
            values (:fuente, :id, :contenido, :huella, :modelo, :dimension, cast(:vector as extensions.vector))
            on conflict (tabla_origen, id_origen, modelo) do update set
                contenido = excluded.contenido, contenido_hash = excluded.contenido_hash,
                dimension = excluded.dimension, embedding = excluded.embedding, indexado_en = now()
        """), {"fuente": fuente, "id": documento.id_origen,
                "contenido": documento.contenido, "huella": documento.huella,
                "modelo": proveedor.model_name, "dimension": proveedor.dimensions,
                "vector": json.dumps(vector)})


def _limpiar_huerfanos(db, fuente: str, proveedor, documentos: list[Documento]) -> None:
    # También elimina las filas de origen cuyo texto quedó vacío.
    parametros = {"fuente": fuente, "modelo": proveedor.model_name}
    if documentos:
        parametros["ids"] = [documento.id_origen for documento in documentos]
        db.execute(text("""
            delete from sihs_private.rag_documentos
            where tabla_origen = :fuente and modelo = :modelo
              and not (id_origen = any(:ids))
        """), parametros)
    else:
        db.execute(text("""
            delete from sihs_private.rag_documentos
            where tabla_origen = :fuente and modelo = :modelo
        """), parametros)


async def indexar_fuente(db, proveedor, fuente: str, *, lote: int = 32):
    """Sincroniza una fuente. Es seguro repetir después de un fallo.

    La limpieza de huérfanos se hace solo tras procesar la fuente completa.
    El caller controla el commit/rollback de la transacción.
    """
    if fuente not in FUENTES or not 1 <= lote <= 32:
        raise ValueError("Fuente o tamaño de lote inválido")
    pk, campos = FUENTES[fuente]
    filas = db.execute(select(pk, *campos).order_by(pk)).all()
    documentos = _preparar_documentos(filas)
    existentes = _leer_existentes(db, fuente, proveedor)
    pendientes = [documento for documento in documentos
                  if existentes.get(documento.id_origen) != documento.huella]

    for inicio in range(0, len(pendientes), lote):
        await _indexar_lote(db, proveedor, fuente, pendientes[inicio:inicio + lote])

    _limpiar_huerfanos(db, fuente, proveedor, documentos)
    return {"fuente": fuente, "leidos": len(filas), "actualizados": len(pendientes),
            "sin_cambios": len(documentos) - len(pendientes)}
