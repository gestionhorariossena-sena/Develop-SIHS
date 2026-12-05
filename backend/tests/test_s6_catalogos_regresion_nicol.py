"""Regresiones de catálogo: contratos de servicio y errores de integridad.

Los repositorios se sustituyen por dobles estrictos. No se simula la lógica
de negocio ni se abre una conexión externa.
"""
from types import SimpleNamespace
from unittest.mock import Mock

import pytest
from fastapi import HTTPException
from sqlalchemy.exc import IntegrityError

from app.repositories.ambiente_repository import AmbienteRepository
from app.repositories.sede_repository import SedeRepository
from app.repositories.coordinacion_repository import CoordinacionRepository
from app.repositories.guia_repository import GuiaRepository
from app.schemas.ambiente import AmbienteCreate, AmbienteUpdate
from app.services.ambiente_service import AmbienteService
from app.services.coordinacion_service import CoordinacionService
from app.services.guia_service import GuiaService


@pytest.fixture
def ambientes():
    repo = Mock(spec=AmbienteRepository)
    sedes = Mock(spec=SedeRepository)
    db = Mock()
    sedes.get.return_value = object()
    repo.get.return_value = object()
    return AmbienteService(repo, sedes), repo, sedes, db


def _datos(clase=AmbienteCreate, tipo="regular"):
    return clase(numeroAmbiente=101, nombreAmbiente="Sala", tipoAmbiente=tipo, idSede=1)


def test_ambiente_lista_valida_sede_y_no_consulta_si_no_existe(ambientes):
    servicio, repo, sedes, db = ambientes
    assert servicio.list(db, 1) is repo.list.return_value
    repo.list.assert_called_once_with(db, 1)
    sedes.get.return_value = None
    with pytest.raises(HTTPException) as exc:
        servicio.list(db, 99)
    assert exc.value.status_code == 404
    repo.list.assert_called_once_with(db, 1)


def test_ambiente_get_inexistente(ambientes):
    servicio, repo, _, db = ambientes
    repo.get.return_value = None
    with pytest.raises(HTTPException) as exc:
        servicio.get(db, 99)
    assert exc.value.status_code == 404


@pytest.mark.parametrize("tipo,nombre", [("regular", "Ambiente"), ("especial", "Sala")])
def test_ambiente_crear_normaliza_solo_regular(ambientes, tipo, nombre):
    servicio, repo, _, db = ambientes
    datos = _datos(tipo=tipo)
    assert servicio.create(db, datos) is repo.create.return_value
    assert repo.create.call_args.args[1].nombre == nombre
    assert datos.nombre == "Sala"


def test_ambiente_crear_sede_inexistente(ambientes):
    servicio, repo, sedes, db = ambientes
    sedes.get.return_value = None
    with pytest.raises(HTTPException) as exc:
        servicio.create(db, _datos())
    assert exc.value.status_code == 404
    repo.create.assert_not_called()


@pytest.mark.parametrize("duplicado", [True, False])
def test_ambiente_crear_integridad_revierte_transaccion(ambientes, duplicado):
    servicio, repo, _, db = ambientes
    causa = Exception("integridad")
    if duplicado:
        causa.diag = SimpleNamespace(constraint_name="uqAmbienteNumeroSede")
    repo.create.side_effect = IntegrityError("insert", {}, causa)
    with pytest.raises(HTTPException) as exc:
        servicio.create(db, _datos())
    assert exc.value.status_code == 409
    assert exc.value.detail == ("Ya existe el ambiente 101 en esta sede." if duplicado else "No se pudo crear el ambiente.")
    db.rollback.assert_called_once()


def test_ambiente_actualizar_normaliza_y_revierte_integridad(ambientes):
    servicio, repo, _, db = ambientes
    datos = _datos(AmbienteUpdate)
    assert servicio.update(db, 1, datos) is repo.update.return_value
    assert repo.update.call_args.args[1] is repo.get.return_value
    assert repo.update.call_args.args[2].nombre == "Ambiente"
    repo.update.side_effect = IntegrityError("update", {}, Exception("integridad"))
    with pytest.raises(HTTPException) as exc:
        servicio.update(db, 1, datos)
    assert exc.value.status_code == 409
    db.rollback.assert_called_once()


def test_ambiente_eliminar_y_proteger_dependencias(ambientes):
    servicio, repo, _, db = ambientes
    servicio.delete(db, 1)
    repo.delete.assert_called_once_with(db, repo.get.return_value)
    repo.delete.side_effect = IntegrityError("delete", {}, Exception("integridad"))
    with pytest.raises(HTTPException) as exc:
        servicio.delete(db, 1)
    assert exc.value.status_code == 409
    assert "asociado a horarios" in exc.value.detail
    db.rollback.assert_called_once()


@pytest.mark.parametrize(
    "servicio,repo,campos,nuevos",
    [
        (CoordinacionService, CoordinacionRepository,
         {"nombreCoordinacion": "Tecnología"}, {"nombreCoordinacion": "Diseño"}),
        (GuiaService, GuiaRepository,
         {"codigo": "G1", "idPrograma": 1, "idTrimestre": 2},
         {"codigo": "G2", "idPrograma": 3, "idTrimestre": 4}),
    ],
)
def test_catalogo_creacion_edicion_y_eliminacion(monkeypatch, servicio, repo, campos, nuevos):
    db = Mock()
    crear = Mock(side_effect=lambda _db, entidad: entidad)
    consultar = Mock()
    actualizar = Mock(side_effect=lambda _db, entidad: entidad)
    eliminar = Mock()
    listar = Mock(return_value=[])
    for nombre, doble in [("crear", crear), ("obtener_por_id", consultar),
                          ("actualizar", actualizar), ("eliminar", eliminar), ("obtener_todos", listar)]:
        monkeypatch.setattr(repo, nombre, doble)

    entidad = servicio.crear(db, SimpleNamespace(**campos))
    for campo, valor in campos.items():
        assert getattr(entidad, campo) == valor
    consultar.return_value = entidad
    assert servicio.obtener_por_id(db, 1) is entidad
    assert servicio.obtener_todos(db) == []
    assert servicio.actualizar(db, 1, SimpleNamespace(**nuevos)) is entidad
    for campo, valor in nuevos.items():
        assert getattr(entidad, campo) == valor
    assert servicio.eliminar(db, 1) is True
    eliminar.assert_called_once_with(db, entidad)
    consultar.return_value = None
    assert servicio.actualizar(db, 99, SimpleNamespace(**nuevos)) is None
    assert servicio.eliminar(db, 99) is False
    actualizar.assert_called_once_with(db, entidad)
    eliminar.assert_called_once()
