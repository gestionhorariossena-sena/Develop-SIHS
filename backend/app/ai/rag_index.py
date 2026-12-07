"""Indexación explícita de catálogos; no expone consultas al usuario."""
import hashlib
import json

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


async def indexar_fuente(db, proveedor, fuente: str, *, lote: int = 32):
    """Sincroniza una fuente. Es seguro repetir después de un fallo.

    La limpieza de huérfanos se hace solo tras procesar la fuente completa.
    El caller controla el commit/rollback de la transacción.
    """
    if fuente not in FUENTES or not 1 <= lote <= 32:
        raise ValueError("Fuente o tamaño de lote inválido")
    pk, campos = FUENTES[fuente]
    filas = db.execute(select(pk, *campos).order_by(pk)).all()
    ids = [str(row[0]) for row in filas]
    existentes = {row[0]: (row[1], row[2]) for row in db.execute(text("""
        select id_origen, contenido_hash, dimension from sihs_private.rag_documentos
        where tabla_origen = :fuente and modelo = :modelo
    """), {"fuente": fuente, "modelo": proveedor.model_name}).all()}
    if any(dimension != proveedor.dimensions for _, dimension in existentes.values()):
        raise InvalidResponseError("El índice contiene dimensiones incompatibles para este modelo")
    pendientes = []
    for fila in filas:
        contenido = " | ".join(str(valor).strip() for valor in fila[1:] if valor is not None and str(valor).strip())
        if not contenido:
            continue
        huella = hashlib.sha256(contenido.encode("utf-8")).hexdigest()
        if existentes.get(str(fila[0]), (None, None))[0] != huella:
            pendientes.append((str(fila[0]), contenido, huella))
    for inicio in range(0, len(pendientes), lote):
        grupo = pendientes[inicio:inicio + lote]
        respuesta = await proveedor.embed(EmbeddingsRequest([item[1] for item in grupo]))
        if respuesta.model != proveedor.model_name or respuesta.dimensions != proveedor.dimensions or len(respuesta.vectors) != len(grupo):
            raise InvalidResponseError("El proveedor devolvió un lote incompatible")
        for (identificador, contenido, huella), vector in zip(grupo, respuesta.vectors):
            db.execute(text("""
                insert into sihs_private.rag_documentos
                    (tabla_origen, id_origen, contenido, contenido_hash, modelo, dimension, embedding)
                values (:fuente, :id, :contenido, :huella, :modelo, :dimension, cast(:vector as extensions.vector))
                on conflict (tabla_origen, id_origen, modelo) do update set
                    contenido = excluded.contenido, contenido_hash = excluded.contenido_hash,
                    dimension = excluded.dimension, embedding = excluded.embedding, indexado_en = now()
            """), {"fuente": fuente, "id": identificador, "contenido": contenido,
                    "huella": huella, "modelo": proveedor.model_name,
                    "dimension": proveedor.dimensions, "vector": json.dumps(vector)})
    # La identidad deriva exclusivamente de la fuente elegida en FUENTES.
    # Las filas con texto vacío tampoco deben permanecer en el índice.
    ids_con_texto = [str(row[0]) for row in filas if any(v is not None and str(v).strip() for v in row[1:])]
    if ids_con_texto:
        db.execute(text("""delete from sihs_private.rag_documentos where tabla_origen = :fuente
            and modelo = :modelo and not (id_origen = any(:ids))"""),
            {"fuente": fuente, "modelo": proveedor.model_name, "ids": ids_con_texto})
    else:
        db.execute(text("delete from sihs_private.rag_documentos where tabla_origen = :fuente and modelo = :modelo"),
                   {"fuente": fuente, "modelo": proveedor.model_name})
    return {"fuente": fuente, "leidos": len(ids), "actualizados": len(pendientes), "sin_cambios": len(ids_con_texto) - len(pendientes)}
