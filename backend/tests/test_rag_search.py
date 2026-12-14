import asyncio
import hashlib
from types import SimpleNamespace
from unittest.mock import MagicMock

import pytest

from app.ai.ports import EmbeddingsResponse, InvalidResponseError
from app.ai.rag_search import buscar_catalogos, buscar_catalogos_texto


class Proveedor:
    model_name = "modelo"
    dimensions = 2

    async def embed(self, request):
        return EmbeddingsResponse([[0.1, 0.2]], 2, self.model_name)


def test_solo_devuelve_evidencia_que_sigue_vigente():
    texto = "COD | Programa | Tecnólogo"
    huella = hashlib.sha256(texto.encode()).hexdigest()
    filas = [("programas", "1", texto, huella, 0.8),
             ("programas", "2", texto, huella, 0.7),
             ("programas", "3", texto, huella, 0.6)]
    db = MagicMock()
    db.execute.side_effect = [SimpleNamespace(all=lambda: filas),
                              SimpleNamespace(first=lambda: ("COD", "Programa", "Tecnólogo")),
                              SimpleNamespace(first=lambda: ("COD", "Modificado", "Tecnólogo")),
                              SimpleNamespace(first=lambda: None)]
    resultado = asyncio.run(buscar_catalogos(db, Proveedor(), "programa"))
    assert [r["id"] for r in resultado] == ["1"]
    assert resultado[0]["contenido"] == texto


def test_rechaza_modelo_incompatible():
    class Otro(Proveedor):
        async def embed(self, request):
            return EmbeddingsResponse([[0.1, 0.2]], 2, "otro")

    db = MagicMock()
    with pytest.raises(InvalidResponseError):
        asyncio.run(buscar_catalogos(db, Otro(), "programa"))
    db.execute.assert_not_called()


def test_endpoint_exige_autenticacion(client):
    assert client.post('/api/v1/asistente-rag/buscar', json={'pregunta': 'programas'}).status_code in (401, 403)


def test_busqueda_textual_encuentra_registros_reales(db_session):
    from app.models.programa import Programa
    from app.models.resultado_aprendizaje import ResultadoAprendizaje
    from app.models.actividades_aprendizaje import ActividadAprendizaje
    ResultadoAprendizaje.__table__.create(db_session.bind, checkfirst=True)
    ActividadAprendizaje.__table__.create(db_session.bind, checkfirst=True)
    db_session.add(Programa(idPrograma=1, codigoPrograma="ADSO", nombrePrograma="Desarrollo de software", idCoordinacion=1))
    db_session.flush()
    resultado = buscar_catalogos_texto(db_session, "Busca programas de software")
    assert [(r['tabla'], r['id']) for r in resultado] == [('programas', '1')]
