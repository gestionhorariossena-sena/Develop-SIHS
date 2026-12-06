import asyncio
import hashlib
from types import SimpleNamespace
from unittest.mock import MagicMock

import pytest

from app.ai.ports import EmbeddingsResponse
from app.ai.rag_index import indexar_fuente


class Proveedor:
    model_name = "modelo"
    dimensions = 2

    def __init__(self):
        self.calls = 0

    async def embed(self, request):
        self.calls += 1
        return EmbeddingsResponse([[0.1, 0.2] for _ in request.texts], 2, self.model_name)


def test_indexa_solo_cambios_y_permita_repetir():
    db = MagicMock()
    rows = [(1, "COD", "Programa", "Tecnólogo"), (2, "OTRO", "Segundo", None)]
    existing = [("1", hashlib.sha256("COD | Programa | Tecnólogo".encode()).hexdigest(), 2)]
    db.execute.side_effect = [SimpleNamespace(all=lambda: rows), SimpleNamespace(all=lambda: existing), None, None]
    provider = Proveedor()
    result = asyncio.run(indexar_fuente(db, provider, "programas"))
    assert result == {"fuente": "programas", "leidos": 2, "actualizados": 1, "sin_cambios": 1}
    assert provider.calls == 1
    assert db.commit.call_count == 0


def test_no_limpia_huerfanos_si_falla_el_proveedor():
    db = MagicMock()
    db.execute.side_effect = [SimpleNamespace(all=lambda: [(1, "COD", "Programa", None)]), SimpleNamespace(all=lambda: [])]

    class Fallido(Proveedor):
        async def embed(self, request):
            raise RuntimeError("sin proveedor")

    with pytest.raises(RuntimeError):
        asyncio.run(indexar_fuente(db, Fallido(), "programas"))
    assert db.execute.call_count == 2


def test_rechaza_fuentes_no_permitidas():
    with pytest.raises(ValueError):
        asyncio.run(indexar_fuente(MagicMock(), Proveedor(), "usuarios"))
