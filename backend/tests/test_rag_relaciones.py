from app.ai.rag_relaciones import consultar_relacion
from app.models.programa import Programa
from app.models.competencia_formacion import CompetenciaFormacion
from app.models.resultado_aprendizaje import ResultadoAprendizaje
from app.models.especialidad import Especialidad, especialidad_competencia


def test_relaciones_curriculares_con_fuentes(db_session):
    ResultadoAprendizaje.__table__.create(db_session.bind, checkfirst=True)
    db_session.add(Programa(idPrograma=1, codigoPrograma="DEMO-ADSO", nombrePrograma="Software", idCoordinacion=1))
    db_session.add(CompetenciaFormacion(idCompetencia=2, codigo="DEMO-COMP-01", descripcion="Programar", idPrograma=1))
    db_session.add(ResultadoAprendizaje(idResultado=3, codigo="DEMO-RA-01", descripcion="Construir", idCompetencia=2))
    db_session.add(Especialidad(idEspecialidad=4, nombre="Programación"))
    db_session.flush()
    db_session.execute(especialidad_competencia.insert().values(idEspecialidad=4, idCompetencia=2))
    competencias = consultar_relacion(db_session, "¿Qué competencias tiene el programa DEMO-ADSO?")
    assert "Programar [2]" in competencias['respuesta']
    assert competencias['resultados'][1]['id'] == '2'
    resultados = consultar_relacion(db_session, "¿Qué resultados tiene la competencia DEMO-COMP-01?")
    assert "Construir [2]" in resultados['respuesta']
    especialidades = consultar_relacion(db_session, "¿Qué especialidades requiere la competencia DEMO-COMP-01?")
    assert "Programación [2]" in especialidades['respuesta']


def test_sin_codigo_reconocido_no_inventa_relacion(db_session):
    assert consultar_relacion(db_session, '¿Qué competencias tiene el programa inexistente?') is None
