"""Búsqueda de evidencia en catálogos, sin acceso a datos personales."""
import hashlib
import json
import re

from sqlalchemy import select, text

from app.ai.ports import EmbeddingsRequest, InvalidResponseError
from app.ai.rag_index import FUENTES

_PALABRAS_COMUNES = frozenset("que cuales cual como donde cuando tiene tienen del los las una uno para por con sobre hay son esta este y de la el en un una me busca dame programa programas competencia competencias resultado resultados aprendizaje especialidad especialidades".split())


def buscar_catalogos_texto(db, pregunta: str, limite: int = 8):
    """Alternativa por palabras cuando no hay embeddings configurados."""
    from sqlalchemy import cast, or_, String

    palabras = [p for p in re.findall(r"[\w-]+", pregunta.lower())
                if len(p) >= 3 and p not in _PALABRAS_COMUNES][:8]
    if not palabras:
        return []
    resultados = []
    for fuente, (pk, campos) in FUENTES.items():
        condiciones = [cast(campo, String).ilike(f"%{palabra}%")
                       for palabra in palabras for campo in campos]
        filas = db.execute(select(pk, *campos).where(or_(*condiciones)).limit(limite)).all()
        for fila in filas:
            contenido = " | ".join(str(v).strip() for v in fila[1:] if v is not None and str(v).strip())
            resultados.append({"tabla": fuente, "id": str(fila[0]), "contenido": contenido,
                               "similitud": None})
    resultados.sort(key=lambda r: sum(p in r["contenido"].lower() for p in palabras), reverse=True)
    return resultados[:limite]


async def buscar_catalogos(db, proveedor, pregunta: str, limite: int = 8):
    respuesta = await proveedor.embed(EmbeddingsRequest([pregunta]))
    if (respuesta.model != proveedor.model_name or respuesta.dimensions != proveedor.dimensions
            or len(respuesta.vectors) != 1):
        raise InvalidResponseError("El vector de consulta no coincide con el índice")
    filas = db.execute(text("""
        select tabla_origen, id_origen, contenido, contenido_hash,
               1 - (embedding <=> cast(:vector as extensions.vector)) as similitud
        from sihs_private.rag_documentos
        where modelo = :modelo and dimension = :dimension
          and tabla_origen = any(:fuentes)
        order by embedding <=> cast(:vector as extensions.vector)
        limit :limite
    """), {"vector": json.dumps(respuesta.vectors[0]), "modelo": proveedor.model_name,
           "dimension": proveedor.dimensions, "fuentes": list(FUENTES), "limite": limite * 3}).all()
    resultados = []
    for fuente, identificador, contenido, huella, similitud in filas:
        if similitud is None or similitud < 0.35:
            continue
        # El índice puede quedar desactualizado entre sincronizaciones. Nunca
        # devolver registros borrados o cuyo contenido haya cambiado.
        pk, campos = FUENTES[fuente]
        try:
            clave = int(identificador)
        except ValueError:
            continue
        actual = db.execute(select(*campos).where(pk == clave)).first()
        if actual is None:
            continue
        texto_actual = " | ".join(str(v).strip() for v in actual if v is not None and str(v).strip())
        if hashlib.sha256(texto_actual.encode("utf-8")).hexdigest() != huella:
            continue
        resultados.append({"tabla": fuente, "id": identificador, "contenido": contenido,
                           "similitud": similitud})
        if len(resultados) == limite:
            break
    return resultados
