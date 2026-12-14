"""Demostración aislada del cambio y borrado del índice RAG.

Ejecutar desde backend en la rama feature/asistente-rag:
    python -m pytest tests/test_demostracion_indice_nicol.py -q
"""

import asyncio
import hashlib
from types import SimpleNamespace
from unittest.mock import MagicMock

from app.ai.ports import EmbeddingsResponse
from app.ai.rag_index import indexar_fuente


class ProveedorFalso:
    model_name = "modelo-demostracion"
    dimensions = 2

    def __init__(self):
        self.textos = []

    async def embed(self, request):
        self.textos.extend(request.texts)
        return EmbeddingsResponse(
            vectors=[[0.1, 0.2] for _ in request.texts],
            dimensions=self.dimensions,
            model=self.model_name,
        )


def test_cambio_de_texto_actualiza_hash_y_vector():
    anterior = "ADSO | Análisis y desarrollo | Tecnólogo"
    nuevo = "ADSO | Análisis y desarrollo de software | Tecnólogo"
    db = MagicMock()
    db.execute.side_effect = [
        SimpleNamespace(all=lambda: [(1, "ADSO", "Análisis y desarrollo de software", "Tecnólogo")]),
        SimpleNamespace(all=lambda: [("1", hashlib.sha256(anterior.encode()).hexdigest(), 2)]),
        None,  # UPSERT del documento cambiado
        None,  # Limpieza de huérfanos
    ]
    proveedor = ProveedorFalso()

    resultado = asyncio.run(indexar_fuente(db, proveedor, "programas"))

    assert resultado == {"fuente": "programas", "leidos": 1, "actualizados": 1, "sin_cambios": 0}
    assert proveedor.textos == [nuevo]
    sql, parametros = db.execute.call_args_list[2].args
    assert "on conflict" in sql.text.lower()
    assert parametros["contenido"] == nuevo
    assert parametros["huella"] == hashlib.sha256(nuevo.encode()).hexdigest()
    assert parametros["vector"] == "[0.1, 0.2]"


def test_fila_eliminada_borra_documento_sin_calcular_embedding():
    anterior = "ADSO | Análisis y desarrollo | Tecnólogo"
    db = MagicMock()
    db.execute.side_effect = [
        SimpleNamespace(all=lambda: []),  # La fuente ya no tiene la fila
        SimpleNamespace(all=lambda: [("1", hashlib.sha256(anterior.encode()).hexdigest(), 2)]),
        None,  # DELETE de los documentos de esa fuente y modelo
    ]
    proveedor = ProveedorFalso()

    resultado = asyncio.run(indexar_fuente(db, proveedor, "programas"))

    assert resultado == {"fuente": "programas", "leidos": 0, "actualizados": 0, "sin_cambios": 0}
    assert proveedor.textos == []
    sql, parametros = db.execute.call_args_list[2].args
    assert "delete from sihs_private.rag_documentos" in sql.text.lower()
    assert parametros == {"fuente": "programas", "modelo": proveedor.model_name}
