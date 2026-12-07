"""Pruebas aisladas de recuperación y respuesta de la rama SIHS feature/asistente-rag.

Ejecutar desde el directorio backend de SIHS:
    python -m pytest /ruta/test_demostracion_dayana_rag.py -q
"""

import asyncio
import hashlib
from types import SimpleNamespace
from unittest.mock import MagicMock

import pytest

from app.ai.ports import ChatResponse, EmbeddingsResponse
from app.ai.rag_answer import responder_con_fuentes
from app.ai.rag_search import buscar_catalogos


class EmbeddingsFalsos:
    model_name = "bge-m3-demo"
    dimensions = 2

    def __init__(self):
        self.preguntas = []

    async def embed(self, request):
        self.preguntas.extend(request.texts)
        return EmbeddingsResponse(vectors=[[0.8, 0.2]], dimensions=2, model=self.model_name)


class ChatFalso:
    def __init__(self, contenido):
        self.contenido = contenido
        self.llamadas = 0

    async def chat(self, request):
        self.llamadas += 1
        return ChatResponse(self.contenido)


CASOS = [
    ("¿Qué competencias tratan de construir software?", "competencias_formacion", 11,
     ("DEMO-COMP-01", "Construir componentes de software")),
    ("¿Qué programa enseña desarrollo de software?", "programas", 12,
     ("DEMO-ADSO", "Análisis y Desarrollo de Software", "Tecnólogo")),
    ("¿Qué resultado trata sobre pruebas de software?", "resultados_aprendizaje", 13,
     ("DEMO-RA-01", "Realizar pruebas de software")),
]


@pytest.mark.parametrize("pregunta,tabla,identificador,campos", CASOS)
def test_tres_preguntas_semanticas_con_fuente_vigente(pregunta, tabla, identificador, campos):
    contenido = " | ".join(campos)
    huella = hashlib.sha256(contenido.encode("utf-8")).hexdigest()
    db = MagicMock()
    db.execute.side_effect = [
        SimpleNamespace(all=lambda: [(tabla, str(identificador), contenido, huella, 0.82)]),
        SimpleNamespace(first=lambda: campos),
    ]
    proveedor = EmbeddingsFalsos()

    fuentes = asyncio.run(buscar_catalogos(db, proveedor, pregunta))
    assert fuentes == [{"tabla": tabla, "id": str(identificador),
                        "contenido": contenido, "similitud": 0.82}]
    assert proveedor.preguntas == [pregunta]
    consulta, parametros = db.execute.call_args_list[0].args
    assert "embedding <=>" in consulta.text
    assert "modelo = :modelo and dimension = :dimension" in consulta.text
    assert parametros["modelo"] == proveedor.model_name
    assert parametros["dimension"] == proveedor.dimensions

    chat = ChatFalso('{"respuesta":"Encontré un registro pertinente [1]", "fuentes":[1]}')
    respuesta = asyncio.run(responder_con_fuentes(chat, pregunta, fuentes))
    assert respuesta["respuesta"].endswith("[1]")
    assert respuesta["resultados"][0]["referencia"] == 1
    assert respuesta["resultados"][0]["tabla"] == tabla


def test_sin_evidencia_por_umbral_se_abstiene_y_no_llama_chat():
    db = MagicMock()
    db.execute.return_value.all.return_value = [
        ("programas", "12", "DEMO-ADSO | Análisis y Desarrollo de Software | Tecnólogo", "hash", 0.34)
    ]
    fuentes = asyncio.run(buscar_catalogos(db, EmbeddingsFalsos(), "¿Qué programa enseña astronomía?"))
    chat = ChatFalso("no debe usarse")
    respuesta = asyncio.run(responder_con_fuentes(chat, "¿Qué programa enseña astronomía?", fuentes))
    assert fuentes == []
    assert respuesta == {"respuesta": "No encontré información suficiente en los catálogos para responder.",
                         "resultados": []}
    assert db.execute.call_count == 1
    assert chat.llamadas == 0


def test_sin_evidencia_por_registro_modificado_se_abstiene():
    anterior = "DEMO-COMP-01 | Construir componentes de software"
    db = MagicMock()
    db.execute.side_effect = [
        SimpleNamespace(all=lambda: [("competencias_formacion", "11", anterior,
                                      hashlib.sha256(anterior.encode()).hexdigest(), 0.91)]),
        SimpleNamespace(first=lambda: ("DEMO-COMP-01", "Texto cambiado en la tabla oficial")),
    ]
    fuentes = asyncio.run(buscar_catalogos(db, EmbeddingsFalsos(), "¿Qué competencias tratan de software?"))
    chat = ChatFalso("no debe usarse")
    respuesta = asyncio.run(responder_con_fuentes(chat, "pregunta", fuentes))
    assert fuentes == []
    assert respuesta["resultados"] == []
    assert "No encontré información suficiente" in respuesta["respuesta"]
    assert chat.llamadas == 0


def test_cita_inventada_no_se_presenta_como_respuesta():
    fuentes = [{"tabla": "programas", "id": "12", "contenido": "DEMO-ADSO | Software", "similitud": 0.82}]
    chat = ChatFalso('{"respuesta":"El programa es DEMO-ADSO [2]", "fuentes":[2]}')
    respuesta = asyncio.run(responder_con_fuentes(chat, "pregunta", fuentes))
    assert "Revisa las fuentes" in respuesta["respuesta"]
    assert "[2]" not in respuesta["respuesta"]
    assert respuesta["resultados"][0]["referencia"] == 1
