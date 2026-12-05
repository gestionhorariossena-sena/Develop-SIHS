"""S6 Nicol: integración de HorarioRepository con PostgreSQL local.

Reutiliza la guarda y el esquema de test_real_postgres. Cada test usa una
transacción externa y savepoints: incluso los commits del DAO se revierten.
Ejecutar en serie, nunca contra producción.
"""
import uuid
from datetime import date, time

import pytest
from sqlalchemy import insert
from sqlalchemy.exc import DBAPIError
from sqlalchemy.orm import Session

from app.models.ambiente import Ambiente
from app.models.competencia_formacion import CompetenciaFormacion
from app.models.coordinacion import Coordinacion
from app.models.dia_semana import DiaSemana
from app.models.ficha import Ficha
from app.models.horario import Horario, horario_dia
from app.models.jornada import Jornada
from app.models.programa import Programa
from app.models.resultado_aprendizaje import ResultadoAprendizaje
from app.models.sede import Sede
from app.models.trimestre import Trimestre
from app.models.usuario import Usuario
from app.repositories.horario_repository import HorarioRepository as Repo
from tests.test_real_postgres import pg_sessions  # noqa: F401


@pytest.fixture
def pg_db(pg_sessions):
    with pg_sessions.kw["bind"].connect() as connection:
        transaction = connection.begin()
        try:
            with Session(bind=connection, join_transaction_mode="create_savepoint",
                         expire_on_commit=False, autoflush=False) as db:
                yield db
        finally:
            transaction.rollback()


@pytest.fixture
def datos(pg_db):
    db = pg_db
    tag = uuid.uuid4().hex[:8]

    def add(obj):
        db.add(obj)
        db.flush()
        return obj

    coord = add(Coordinacion(nombreCoordinacion=f"Coord {tag}"))
    programa = add(Programa(codigoPrograma=f"PG-{tag}", nombrePrograma="ADSO",
                            nivelFormacion="Técnico", activo=True,
                            idCoordinacion=coord.idCoordinacion))
    periodos = [
        add(Trimestre(nombre=f"Periodo {i}", fechaInicio=date(2026, m, 1),
                      fechaFin=date(2026, m, 28), estado="activo"))
        for i, m in enumerate((1, 2))
    ]
    sedes = [add(Sede(nombre=f"Sede {tag}-{i}", tipo="principal")) for i in range(2)]
    ambientes = [
        add(Ambiente(numero_ambiente=101, nombre="Ambiente", tipo_ambiente="regular",
                     estado_ambiente="disponible", sede_id=s.id))
        for s in sedes
    ]
    jornada = add(Jornada(nombreJornada="Mañana"))
    dias = [add(DiaSemana(nombreDia=n)) for n in ("Lunes", "Martes", "Miércoles")]
    usuarios = [
        add(Usuario(idUsuario=uuid.uuid4(), nombre=f"Instructor {i}",
                    email=f"{uuid.uuid4()}@example.test")) for i in range(2)
    ]
    fichas = [
        add(Ficha(codigoFicha=f"{tag}-{i}", idPrograma=programa.idPrograma,
                  idTrimestre=periodos[0].idTrimestre, idSede=sedes[i].id))
        for i in range(2)
    ]
    competencia = add(CompetenciaFormacion(codigo=tag, descripcion="Competencia",
                                          idPrograma=programa.idPrograma))
    resultado = add(ResultadoAprendizaje(codigo=tag, descripcion="Resultado",
                                        idCompetencia=competencia.idCompetencia))
    base = dict(horaInicio=time(8), horaFin=time(10), idJornada=jornada.idJornada,
                idTrimestre=periodos[0].idTrimestre, idAmbiente=ambientes[0].id,
                idInstructor=usuarios[0].idUsuario, idFicha=fichas[0].idFicha,
                idResultado=resultado.idResultado, activo=True, publicado=True)

    def crear(dias_ids=None, **cambios):
        return Repo.crear(db, Horario(**(base | cambios)),
                          [dias[0].idDia] if dias_ids is None else dias_ids)

    return dict(crear=crear, base=base, dias=dias, periodos=periodos,
                sedes=sedes, ambientes=ambientes, usuarios=usuarios, fichas=fichas)


def ids(rows):
    return [row.idHorario for row in rows]


def test_crud_y_dias(pg_db, datos):
    db = pg_db
    a, b, c = [d.idDia for d in datos["dias"]]
    h = datos["crear"]([b, a])
    pk = h.idHorario
    db.expunge_all()
    h = Repo.obtener_por_id(db, pk)
    assert h is not None
    assert ids(Repo.obtener_todos(db)) == [pk]
    assert set(Repo.obtener_dias(db, pk)) == {a, b}
    assert Repo.obtener_nombres_dias(db, pk) == "Lunes y Martes"
    assert Repo.obtener_dias_por_horarios(db, []) == {}
    assert set(Repo.obtener_dias_por_horarios(db, [pk])[pk]) == {a, b}
    h.horaFin = time(11)
    Repo.actualizar(db, h, [c])
    db.expunge_all()
    h = Repo.obtener_por_id(db, pk)
    assert h.horaFin == time(11)
    assert Repo.obtener_dias(db, pk) == [c]
    h.publicado = False
    Repo.guardar(db, h)
    db.expunge_all()
    h = Repo.obtener_por_id(db, pk)
    assert h.publicado is False
    Repo.eliminar(db, h)
    assert Repo.obtener_por_id(db, pk) is None
    assert Repo.obtener_dias(db, pk) == []


def test_operaciones_sin_commit(pg_db, datos):
    db = pg_db
    a, b = [d.idDia for d in datos["dias"][:2]]
    h = Repo.crear_sin_commit(db, Horario(**datos["base"]), [a])
    pk = h.idHorario
    assert Repo.obtener_por_id(db, pk) is h
    Repo.actualizar_sin_commit(db, h, [b])
    assert Repo.obtener_dias(db, pk) == [b]
    Repo.eliminar_sin_commit(db, h)
    assert Repo.obtener_por_id(db, pk) is None
    assert Repo.obtener_dias(db, pk) == []


def test_filtros_y_relaciones(pg_db, datos):
    db = pg_db
    crear = datos["crear"]
    p1, p2 = [p.idTrimestre for p in datos["periodos"]]
    instructor, otro = [u.idUsuario for u in datos["usuarios"]]
    f1, f2 = [f.idFicha for f in datos["fichas"]]
    a1, a2 = [a.id for a in datos["ambientes"]]
    publicado = crear()
    borrador = crear(publicado=False)
    inactivo = crear(activo=False)
    otro_periodo = crear(idTrimestre=p2)
    ajeno = crear(idInstructor=otro, idFicha=f2, idAmbiente=a2)
    assert set(ids(Repo.obtener_por_instructor(db, instructor))) == {
        publicado.idHorario, borrador.idHorario, otro_periodo.idHorario}
    assert ids(Repo.obtener_por_instructor(db, instructor, excluir_id=borrador.idHorario,
                                          id_trimestre=p1)) == [publicado.idHorario]
    assert set(ids(Repo.obtener_por_instructor(db, instructor,
                    fecha_inicio=date(2026, 1, 1), fecha_fin=date(2026, 1, 28)))) == {
        publicado.idHorario, borrador.idHorario}
    assert set(ids(Repo.obtener_por_ficha(db, f1))) == {
        publicado.idHorario, borrador.idHorario, inactivo.idHorario, otro_periodo.idHorario}
    assert ids(Repo.obtener_publicados_por_ficha(db, f1, p1)) == [publicado.idHorario]
    assert set(ids(Repo.obtener_publicados_por_ficha(db, f1))) == {
        publicado.idHorario, otro_periodo.idHorario}
    assert ids(Repo.obtener_por_ambiente(db, a2)) == [ajeno.idHorario]
    assert set(ids(Repo.obtener_activos(db, p1, datos["sedes"][0].id))) == {
        publicado.idHorario, borrador.idHorario}
    assert [p.idTrimestre for p in Repo.obtener_periodos_publicados_por_instructor(
        db, instructor)] == [p2, p1]
    assert ids(Repo.obtener_por_ids(db, [ajeno.idHorario, publicado.idHorario],
                                   bloquear=True)) == [ajeno.idHorario, publicado.idHorario]
    assert Repo.obtener_por_ids(db, []) == []
    pk = publicado.idHorario
    db.expunge_all()
    fila = next(h for h in Repo.obtener_por_ficha(db, f1) if h.idHorario == pk)
    assert fila.instructor.idUsuario == instructor
    assert fila.ficha.idFicha == f1
    assert fila.ambiente.id == a1
    assert fila.resultado.descripcion == "Resultado"


def test_solapes_join_filtros_y_orden(pg_db, datos):
    db = pg_db
    a, b, c = [d.idDia for d in datos["dias"]]
    crear = datos["crear"]
    primero = crear([a, b])
    segundo = crear([a], horaInicio=time(9), horaFin=time(11))
    crear([a], activo=False)
    crear([a], idTrimestre=datos["periodos"][1].idTrimestre)
    crear([c])
    crear([a], horaInicio=time(10), horaFin=time(12))
    crear([a], idInstructor=datos["usuarios"][1].idUsuario)
    args = (db, "idInstructor", datos["base"]["idInstructor"], [a, b],
            time(8), time(10), datos["base"]["idTrimestre"])
    assert ids(Repo.buscar_solapes(*args)) == [primero.idHorario, segundo.idHorario]
    assert Repo.buscar_solape(*args).idHorario in {primero.idHorario, segundo.idHorario}
    assert Repo.buscar_solape(*args, excluir_id=primero.idHorario).idHorario == segundo.idHorario
    assert ids(Repo.buscar_solapes(*args, excluir_id=primero.idHorario)) == [segundo.idHorario]


def test_resultados_repetidos(pg_db, datos):
    db = pg_db
    a, b, c = [d.idDia for d in datos["dias"]]
    crear = datos["crear"]
    crear([a])
    segundo = crear([b])
    tercero = crear([c])
    crear([b], activo=False)
    crear([b], idInstructor=datos["usuarios"][1].idUsuario)
    crear([b], idTrimestre=datos["periodos"][1].idTrimestre)
    base = datos["base"]
    args = (db, base["idFicha"], base["idResultado"], base["idInstructor"],
            [a], base["idTrimestre"])
    assert ids(Repo.buscar_resultados_repetidos_en_ficha(*args)) == [
        segundo.idHorario, tercero.idHorario]
    assert Repo.buscar_resultado_en_ficha(*args).idHorario == segundo.idHorario
    assert Repo.buscar_resultado_en_ficha(*args, excluir_id=segundo.idHorario).idHorario == tercero.idHorario


@pytest.mark.parametrize("campo", ["horaInicio", "horaFin", "idJornada",
    "idTrimestre", "idAmbiente", "idInstructor", "idFicha", "idResultado",
    "fechaCreacion", "fechaModificacion", "activo", "publicado"])
def test_not_null(pg_db, datos, campo):
    with pytest.raises(DBAPIError) as error:
        with pg_db.begin_nested():
            pg_db.execute(insert(Horario).values(**(datos["base"] | {campo: None})))
    assert error.value.orig.sqlstate == "23502"


@pytest.mark.parametrize("campo,modelo,pk", [
    ("idJornada", Jornada, "idJornada"),
    ("idTrimestre", Trimestre, "idTrimestre"),
    ("idAmbiente", Ambiente, "id"),
    ("idFicha", Ficha, "idFicha"),
    ("idResultado", ResultadoAprendizaje, "idResultado"),
    ("idInstructor", Usuario, "idUsuario"),
])
def test_fk(pg_db, datos, campo, modelo, pk):
    existente = {row[0] for row in pg_db.query(getattr(modelo, pk)).all()}
    inexistente = uuid.uuid4() if campo == "idInstructor" else max(existente) + 1
    assert inexistente not in existente
    with pytest.raises(DBAPIError) as error:
        with pg_db.begin_nested():
            pg_db.execute(insert(Horario).values(**(datos["base"] | {campo: inexistente})))
    assert error.value.orig.sqlstate == "23503"


@pytest.mark.parametrize("fin", [time(8), time(7)])
def test_check_horas(pg_db, datos, fin):
    with pytest.raises(DBAPIError) as error:
        with pg_db.begin_nested():
            pg_db.execute(insert(Horario).values(**(datos["base"] | {"horaFin": fin})))
    assert error.value.orig.sqlstate == "23514"


def test_unique_horario_dia(pg_db, datos):
    h = datos["crear"]()
    with pytest.raises(DBAPIError) as error:
        with pg_db.begin_nested():
            pg_db.execute(horario_dia.insert().values(
                idHorario=h.idHorario, idDia=datos["dias"][0].idDia))
    assert error.value.orig.sqlstate == "23505"


def test_longitud_y_unique_ficha(pg_db, datos):
    ficha = datos["fichas"][0]
    base = dict(idPrograma=ficha.idPrograma, idTrimestre=ficha.idTrimestre)
    pg_db.execute(insert(Ficha).values(**base, codigoFicha="X" * 50))
    for codigo, estado in [(ficha.codigoFicha, "23505"), ("X" * 51, "22001")]:
        with pytest.raises(DBAPIError) as error:
            with pg_db.begin_nested():
                pg_db.execute(insert(Ficha).values(**base, codigoFicha=codigo))
        assert error.value.orig.sqlstate == estado
