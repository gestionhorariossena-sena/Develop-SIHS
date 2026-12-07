"""Consultas explícitas de relaciones curriculares, sin SQL generado por IA."""
import re

from sqlalchemy import func, select

from app.models.programa import Programa
from app.models.competencia_formacion import CompetenciaFormacion
from app.models.resultado_aprendizaje import ResultadoAprendizaje
from app.models.especialidad import Especialidad, especialidad_competencia


def consultar_relacion(db, pregunta):
    texto = pregunta.lower()
    codigos = [p for p in re.findall(r"[\w-]+", texto) if len(p) >= 3][:30]
    if not codigos:
        return None
    if "competencia" in texto and "programa" in texto:
        padres = db.execute(select(Programa).where(func.lower(Programa.codigoPrograma).in_(codigos))).scalars().all()
        if len(padres) != 1:
            return None
        padre = padres[0]
        filas = db.execute(select(CompetenciaFormacion).where(
            CompetenciaFormacion.idPrograma == padre.idPrograma).order_by(CompetenciaFormacion.idCompetencia).limit(51)).scalars().all()
        cabecera = f"Competencias del programa {padre.nombrePrograma} ({padre.codigoPrograma}) [1]:"
        origen = {"tabla": "programas", "id": str(padre.idPrograma), "contenido": f"{padre.codigoPrograma} | {padre.nombrePrograma}", "referencia": 1}
        elementos = [("competencias_formacion", f.idCompetencia, f.codigo, f.descripcion) for f in filas]
    elif "resultado" in texto and "competencia" in texto:
        padres = db.execute(select(CompetenciaFormacion).where(func.lower(CompetenciaFormacion.codigo).in_(codigos))).scalars().all()
        if len(padres) != 1:
            return None
        padre = padres[0]
        filas = db.execute(select(ResultadoAprendizaje).where(
            ResultadoAprendizaje.idCompetencia == padre.idCompetencia).order_by(ResultadoAprendizaje.idResultado).limit(51)).scalars().all()
        cabecera = f"Resultados de la competencia {padre.codigo} [1]:"
        origen = {"tabla": "competencias_formacion", "id": str(padre.idCompetencia), "contenido": f"{padre.codigo} | {padre.descripcion}", "referencia": 1}
        elementos = [("resultados_aprendizaje", f.idResultado, f.codigo, f.descripcion) for f in filas]
    elif "especialidad" in texto and "competencia" in texto:
        padres = db.execute(select(CompetenciaFormacion).where(func.lower(CompetenciaFormacion.codigo).in_(codigos))).scalars().all()
        if len(padres) != 1:
            return None
        padre = padres[0]
        filas = db.execute(select(Especialidad).join(especialidad_competencia).where(
            especialidad_competencia.c.idCompetencia == padre.idCompetencia).order_by(Especialidad.idEspecialidad).limit(51)).scalars().all()
        cabecera = f"Especialidades asociadas a la competencia {padre.codigo} [1]:"
        origen = {"tabla": "competencias_formacion", "id": str(padre.idCompetencia), "contenido": f"{padre.codigo} | {padre.descripcion}", "referencia": 1}
        elementos = [("especialidades", f.idEspecialidad, f.nombre, f.descripcion) for f in filas]
    else:
        return None
    fuentes = [origen]
    lineas = [cabecera]
    for tabla, identificador, codigo, descripcion in elementos[:50]:
        referencia = len(fuentes) + 1
        contenido = " | ".join(str(v) for v in (codigo, descripcion) if v)
        fuentes.append({"tabla": tabla, "id": str(identificador), "contenido": contenido, "referencia": referencia})
        lineas.append(f"• {contenido} [{referencia}]")
    if not elementos:
        lineas.append("No hay registros relacionados disponibles.")
    if len(elementos) > 50:
        lineas.append("Se muestran los primeros 50 resultados.")
    return {"respuesta": "\n".join(lineas), "resultados": fuentes}
