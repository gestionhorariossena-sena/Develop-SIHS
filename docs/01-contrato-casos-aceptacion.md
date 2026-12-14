# Contrato y casos de aceptación — Asistente RAG SIHS

**Rama:** `feature/asistente-rag`  
**Fecha:** 2026-11-28  
**Estado:** Borrador para revisión  
**Fuentes:** `backend/app/models/`, `backend/app/core/supabase_auth.py`, `supabase/seed.sql`, `supabase/migrations/20261118231423_sihs_schema_from_20261118_backup.sql`, `make demo-info`

**Entorno de los casos:** demo local recién inicializada con `supabase/seed.sql`. Los conteos de Supabase remoto son una fotografía distinta y no determinan las respuestas esperadas de esta matriz. Resolver los IDs reales por código o nombre antes de citar un registro; el valor `1` solo corresponde a una base local recién creada.

---

## 1. Inventario completo de tablas del esquema

| Tabla | Tipo de uso | Texto útil para RAG | Consultas SQL típicas | Permisos especiales / RLS |
|-------|-------------|---------------------|----------------------|---------------------------|
| `actividades_aprendizaje` | Curricular | **Sí** (`descripcion`, `tipoActividad`, `codigo`) | JOIN con `resultados_aprendizaje` | Lectura: Coordinador, Admin. En la base remota consultada: 0 filas; en la semilla local: 1 |
| `alembic_version` | Sistema | No | Versión de migración | Solo sistema |
| `ambientes` | Operativo | **Sí** (`nombreAmbiente`, `especialidadSala`, `responsableLlaves`) | Disponibilidad, capacidad, sede | Lectura: Coordinador, Admin, Instructor (solo catálogo) |
| `anotaciones_horario` | Operativo | Parcial (`nota`) | CRUD por usuario/horario | Propietario o Coordinador/Admin |
| `asistencias` | Operativo | No | Registro, resumen por aprendiz/ficha/horario | Instructor (su ficha), Aprendiz (suyo), Coordinador/Admin |
| `auditoria` | Operativo | Parcial (`detalle`) | Logs de acciones | Solo Admin |
| `avisos` | Comunicación | **Sí** (`titulo`, `cuerpo`, `categoria`) | Listar por ficha/sede/vigencia | En la semilla local: 1 fila. Publicador: Coordinador/Admin. Lectura: según `idFicha`/`idSede` |
| `competencias_formacion` | Curricular | **Sí** (`descripcion`, `codigo`) | Árbol curricular, vínculo especialidades | Lectura: Coordinador, Admin, Instructor (catálogo) |
| `conversaciones` | Comunicación | No | CRUD mensajes entre instructor-aprendiz | Participantes |
| `coordinaciones` | Catálogo | Parcial (`nombreCoordinacion`) | Listar, filtro por programa | Lectura: todos autenticados |
| `diasDeLaSemana` | Catálogo | No | Mapeo id→nombre | Lectura: todos |
| `especialidades` | Catálogo | **Sí** (`nombre`, `descripcion`) | Vínculo instructor↔competencia | Lectura: Coordinador, Admin, Instructor |
| `especialidad_competencia` | Catálogo | No | Mapeo especialidad↔competencia | Lectura: Coordinador, Admin |
| `fichas` | Operativo | Parcial (`codigoFicha`) | CRUD, listar por programa/trimestre/sede | Coordinador/Admin (escritura), Instructor/Aprendiz (solo su ficha) |
| `ficha_usuario` | Operativo | No | Matrícula, rol en ficha | Coordinador/Admin, propio usuario |
| `guias` | Curricular | Parcial (`codigo`) | Vínculo programa-trimestre | Lectura: Coordinador, Admin |
| `horarios` | Operativo | No | CRUD, validación, auditoría, disponibilidad | Coordinador/Admin (escritura), Instructor/Aprendiz (lectura propia) |
| `horario_dia` | Operativo | No | Días de un horario | Igual que `horarios` |
| `horarios_guardados` | Legacy | Parcial (`ficha`, `bloques` JSONB) | Historial constructor | Propietario |
| `jornadas` | Catálogo | Parcial (`nombreJornada`) | Mapeo id→nombre | Lectura: todos |
| `mensajes` | Comunicación | **Sí** (`contenido`) | Historial conversación | Participantes |
| `notificaciones` | Comunicación | Parcial (`mensaje`) | Listar no leídas | Propietario |
| `programas` | Curricular | **Sí** (`nombrePrograma`, `codigoPrograma`, `nivelFormacion`) | CRUD, listar por coordinación | Coordinador/Admin (escritura), lectura catálogo: todos |
| `publicaciones_programadas` | Operativo | Parcial (`resultado`) | Programar/ejecutar publicación | Coordinador/Admin |
| `publicacion_programada_horarios` | Operativo | No | Detalle de publicación | Coordinador/Admin |
| `resultados_aprendizaje` | Curricular | **Sí** (`descripcion`, `codigo`) | Árbol curricular, horas, fase | Lectura: Coordinador, Admin, Instructor (catálogo) |
| `roles` | Catálogo | No | Mapeo id→nombre | Lectura: todos |
| `sedes` | Catálogo | **Sí** (`nombreSede`, `direccion`) | Listar, filtro | Lectura: todos |
| `solicitud_cambio_horario` | Operativo | Parcial (`motivo`) | Flujo solicitud→resolución | Instructor (crear), Coordinador/Admin (resolver) |
| `solicitudes_acceso` | Operativo | Parcial (`motivo`) | Registro de acceso | Aprendiz (crear), Admin (aprobar) |
| `trimestres` | Catálogo | Parcial (`nombre`, `fechaInicio`, `fechaFin`, `estado`) | Filtro vigente, listar | Lectura: todos autenticados |
| `usuario_especialidad` | Catálogo | No | Especialidades de instructor | Propietario, Coordinador/Admin |
| `usuario_rol` | Catálogo | No | Roles de usuario | Propietario, Admin |
| `usuarios` | Catálogo | Parcial (`nombre`, `email`, `numeroDocumento`, `sigla`) | Perfil, directores | Propietario, Admin, Coordinador (lista) |
| `worker_publicacion_estado` | Sistema | No | Estado worker | Solo sistema |

---

## 2. Tablas textuales elegibles para demostración RAG (≥4)

| Tabla | Filas en seed demo | Filas en Supabase real (2026-11-28) | Comentario |
|-------|-------------------|--------------------------------------|------------|
| `competencias_formacion` | 1 | ≥1 | Texto curricular rico, vínculo a programa |
| `resultados_aprendizaje` | 1 | ≥1 | Descripciones de resultados, horas, fase |
| `actividades_aprendizaje` | 1 | **0** | **Vacía en producción** — no usar para demo RAG |
| `especialidades` | 1 | ≥1 | Nombres y descripciones cortas |
| `programas` | 1 | ≥1 | Nombres y códigos de programa |
| `avisos` | 1 | **1** | Muy poca data — complementaria |
| `ambientes` | 2 | ≥2 | Nombres, especialidad de sala |
| `sedes` | 1 | ≥1 | Nombres y direcciones |
| `mensajes` | 0 | ≥0 | Conversaciones instructor-aprendiz (sensible, requiere RLS estricto) |

**Selección para demo (4+ tablas con datos reales):**
1. `competencias_formacion` — núcleo curricular
2. `resultados_aprendizaje` — detalle de qué se aprende
3. `especialidades` — qué sabe dictar cada instructor
4. `programas` — catálogo de programas
5. `ambientes` — recursos físicos (complementario)
6. `sedes` — ubicaciones (complementario)

> **Nota:** `actividades_aprendizaje` y `avisos` tienen datos insuficientes en Supabase real. Se excluyen de la demo RAG principal.

---

## 3. Roles de demo y permisos (verificados con `make demo-info`)

| Cuenta | Email | Rol | Permisos clave |
|--------|-------|-----|----------------|
| Administrador | `admin.demo@sihs.local` | Administrador | Todo: usuarios, roles, catálogos, horarios, auditoría |
| Coordinador | `coordinador.demo@sihs.local` | Coordinador | Programación, catálogos lectura/escritura, fichas, horarios, auditoría |
| Instructor | `instructor.demo@sihs.local` | Instructor | Mi horario, asistencia, mis solicitudes, catálogos solo lectura |
| Aprendiz | `aprendiz.demo@sihs.local` | Aprendiz | Mi horario, mi asistencia, mensajes, notificaciones |

Las credenciales de prueba se consultan con `make demo-info`; no se copian aquí.

---

## 4. Matriz de ≥20 preguntas reales del chat

### 4.1 Preguntas de Currículo (RAG)

| # | Pregunta | Rol | Tablas | Tipo | IDs esperados (seed) | Respuesta verificable |
|---|----------|-----|--------|------|---------------------|----------------------|
| 1 | ¿Qué competencias tiene el programa DEMO-ADSO? | Coord/Admin | `competencias_formacion`, `programas` | RAG | `codigo=DEMO-COMP-01`, `codigoPrograma=DEMO-ADSO` | "Construir componentes de software (DEMO-COMP-01)" |
| 2 | ¿Cuáles son los resultados de aprendizaje de la competencia DEMO-COMP-01? | Coord/Admin/Instr | `resultados_aprendizaje`, `competencias_formacion` | RAG | `codigo=DEMO-RA-01`, `codigo=DEMO-COMP-01` | "Implementar una funcionalidad de SIHS (DEMO-RA-01), 48h, Fase 1" |
| 3 | ¿Qué actividades prácticas tiene el resultado DEMO-RA-01? | Coord/Admin/Instr | `actividades_aprendizaje`, `resultados_aprendizaje` | RAG | `codigo=DEMO-ACT-01` en demo local | "Construir y probar el flujo de horarios, 180 minutos" |
| 4 | ¿Qué especialidades se necesitan para dictar la competencia DEMO-COMP-01? | Coord/Admin | `especialidades`, `especialidad_competencia`, `competencias_formacion` | Mixto (RAG + SQL) | `nombre=Programación`, `codigo=DEMO-COMP-01` | "Programación — Diseño y desarrollo de software" |
| 5 | ¿Cuál es el nivel de formación del programa Análisis y Desarrollo de Software? | Todos | `programas` | RAG | `codigoPrograma=DEMO-ADSO` | "Tecnólogo" |
| 6 | Busca competencias relacionadas con "software" en el currículo | Coord/Admin | `competencias_formacion` | RAG (búsqueda semántica) | `codigo=DEMO-COMP-01` | "Construir componentes de software" |

### 4.2 Preguntas de Horarios y Disponibilidad (SQL)

| # | Pregunta | Rol | Tablas | Tipo | IDs esperados (seed) | Respuesta verificable |
|---|----------|-----|--------|------|---------------------|----------------------|
| 7 | ¿Qué horarios tiene la ficha DEMO-2874521 en el trimestre vigente? | Coord/Admin/Instr (si es su ficha) | `horarios`, `horario_dia`, `fichas`, `trimestres`, `jornadas`, `diasDeLaSemana` | SQL | `codigoFicha=DEMO-2874521`, `nombre=Demo vigente` | "Lunes y Miércoles 08:00-10:00, Ambiente 201, Instructor Demo, RA DEMO-RA-01" |
| 8 | ¿Qué ambientes están libres el Lunes 08:00-10:00 en el trimestre actual? | Coord/Admin | `ambientes`, `horarios`, `horario_dia`, `trimestres`, `sedes` | SQL | `numeroAmbiente=101` libre; `numeroAmbiente=201` ocupado | "Ambiente 101 (regular) disponible. Laboratorio 201 ocupado por ficha DEMO-2874521" |
| 9 | ¿Cuántas horas tiene asignadas el Instructor Demo esta semana? | Coord/Admin/Instr (propio) | `horarios`, `horario_dia`, `trimestres`, `jornadas` | SQL | `idInstructor=<uuid-instructor>` | "4 horas (2 bloques × 2h en Mañana Lunes/Miércoles)" |
| 10 | ¿Hay cruces de horario para la ficha DEMO-2874521? | Coord/Admin | `horarios`, `horario_dia` (vía auditoría) | SQL | N/A (seed tiene 1 horario sin cruces) | "No se detectaron cruces en la ficha DEMO-2874521" |
| 11 | ¿Qué instructores de la especialidad Programación están disponibles el Martes 14:00-16:00? | Coord/Admin | `usuarios`, `usuario_especialidad`, `especialidades`, `horarios`, `horario_dia`, `trimestres` | Mixto | `idInstructor=<uuid-instructor>` (ocupado Lunes/Miércoles) | "Instructor Demo (especialidad Programación) LIBRE el Martes 14:00-16:00" |
| 12 | Muéstrame el horario completo del trimestre "Demo vigente" | Coord/Admin | `horarios`, `horario_dia`, `fichas`, `programas`, `ambientes`, `usuarios`, `resultados_aprendizaje`, `jornadas`, `diasDeLaSemana` | SQL | Múltiples | Tabla con todas las columnas: ficha, instructor, ambiente, RA, días, horas, jornada |

### 4.3 Preguntas de Fichas y Usuarios (SQL)

| # | Pregunta | Rol | Tablas | Tipo | IDs esperados (seed) | Respuesta verificable |
|---|----------|-----|--------|------|---------------------|----------------------|
| 13 | ¿Cuántos aprendices tiene la ficha DEMO-2874521? | Coord/Admin/Instr (su ficha) | `fichas`, `ficha_usuario`, `usuarios` | SQL | `codigoFicha=DEMO-2874521` | "1 aprendiz (Aprendiz Demo)" |
| 14 | ¿Qué fichas tiene asignadas el Instructor Demo este trimestre? | Coord/Admin/Instr (propio) | `horarios`, `fichas`, `trimestres` | SQL | `codigoFicha=DEMO-2874521` | "Ficha DEMO-2874521 (Análisis y Desarrollo de Software)" |
| 15 | ¿Qué programa y trimestre tiene la ficha DEMO-2874521? | Coord/Admin/Instr/Aprendiz (su ficha) | `fichas`, `programas`, `trimestres` | SQL | `codigoFicha=DEMO-2874521`, `codigoPrograma=DEMO-ADSO`, `nombre=Demo vigente` | "Programa: Análisis y Desarrollo de Software (DEMO-ADSO), Trimestre: Demo vigente" |
| 16 | ¿Cuál es la carga docente del Instructor Demo? | Coord/Admin/Instr (propio) | `horarios`, `horario_dia`, `trimestres`, `jornadas`, `usuarios` | SQL | `idInstructor=<uuid>` | "4 horas/semana (límite RF-011: 32h para planta). 12.5% ocupación" |

### 4.4 Preguntas sin datos, con acceso limitado o fuera del chat

| # | Pregunta | Rol | Resultado esperado | Justificación |
|---|----------|-----|-------------------|---------------|
| 17 | ¿Qué notas tiene el Aprendiz Demo en la ficha DEMO-2874521? | Aprendiz (propio) / Coord/Admin | **Sin información disponible** — no existe tabla de notas/calificaciones en el esquema | Fuera de alcance actual |
| 18 | ¿Cuál es el salario del Instructor Demo? | Cualquiera | **Sin información disponible** — no se almacena salario en el esquema | No inventar datos personales |
| 19 | ¿Qué mensajes privados envió el Instructor Demo al Aprendiz Demo? | Instructor (emisor) / Aprendiz (receptor) / Admin | **Solo participantes** — RLS en `mensajes` + `conversaciones` | Conversaciones 1-a-1 |
| 20 | Genérame un horario completo para el próximo trimestre | Coord/Admin | **Requiere asistente de programación (OR-Tools), no chat RAG** | Flujo separado en `/horarios/asistente-ia` |
| 21 | ¿Puede el Instructor Demo dictar la competencia DEMO-COMP-01? | Coord/Admin | **Sí, según la semilla local** — tiene la especialidad Programación vinculada a la competencia | Verificación de `usuario_especialidad` y `especialidad_competencia` |
| 22 | ¿Qué avisos hay publicados para mi ficha? | Aprendiz/Instr (su ficha) | **1 aviso en seed** — "Bienvenido al entorno demo" | `avisos` para `codigoFicha=DEMO-2874521` |
| 23 | ¿Cuándo termina el trimestre actual? | Todos | `trimestres` → `fechaFin` | "Demo vigente: current_date + 120 días" |

---

## 5. Criterios de cita de origen (source citation)

Toda respuesta del asistente **debe** incluir referencias trazables:

| Tipo de consulta | Formato de cita | Ejemplo |
|------------------|-----------------|---------|
| RAG (texto curricular) | `[tabla:idColumna=valor, campo="texto"]` | `[competencias_formacion:idCompetencia=1, campo="descripcion"]` |
| SQL (datos operativos) | `[tabla:idPK=valor, columnas...]` | `[horarios:idHorario=5, ficha="DEMO-2874521", instructor="Instructor Demo"]` |
| Mixto | Combinación de ambas | `[resultados_aprendizaje:idResultado=1] + [horarios:idHorario=5]` |
| Sin datos | `[sin_resultados: tabla=X, filtro=Y]` | `[sin_resultados: tabla=actividades_aprendizaje, filtro=idResultado=1]` |

**Regla:** Cada hecho afirmado en la respuesta debe tener al menos una cita. Si no hay evidencia, la respuesta debe decir explícitamente "No hay información disponible en el sistema para..." y citar la consulta vacía.

---

## 6. Datos semilla de referencia (entorno demo local)

```sql
-- IDs de una base demo recién inicializada; en otra base resolver por código/nombre.
-- Programas
idPrograma=1  -- DEMO-ADSO, "Análisis y Desarrollo de Software"

-- Trimestres
idTrimestre=1 -- "Demo vigente", activo, fechaInicio=current_date-30, fechaFin=current_date+120

-- Fichas
idFicha=1     -- DEMO-2874521, idPrograma=1, idTrimestre=1, faseActual=1

-- Competencias
idCompetencia=1 -- DEMO-COMP-01, "Construir componentes de software", idPrograma=1

-- Resultados
idResultado=1   -- DEMO-RA-01, "Implementar una funcionalidad de SIHS", idCompetencia=1, horasAsignadas=48, numeroFase=1

-- Actividades (una fila en demo local; vacía en la base remota consultada)
idActividad=1   -- DEMO-ACT-01, "Construir y probar el flujo de horarios", tipoActividad="Práctica", duracionMinutos=180, idResultado=1

-- Especialidades
idEspecialidad=1 -- "Programación", "Diseño y desarrollo de software"

-- Ambientes
idAmbiente=1  -- "Ambiente", numeroAmbiente=101, tipoAmbiente="regular", idSede=1
idAmbiente=2  -- "Laboratorio de Software", numeroAmbiente=201, tipoAmbiente="especial", especialidadSala="Programación", idSede=1

-- Jornadas
idJornada=1 -- "Mañana"
idJornada=2 -- "Tarde"

-- Usuarios (UUIDs generados, emails fijos)
-- admin.demo@sihs.local -> Administrador
-- coordinador.demo@sihs.local -> Coordinador
-- instructor.demo@sihs.local -> Instructor (especialidad Programación, tipoContrato=planta, horasContratadasSemana=32)
-- aprendiz.demo@sihs.local -> Aprendiz (vinculado a ficha DEMO-2874521)

-- Horario de ejemplo
idHorario=1 -- 08:00-10:00, idJornada=1, idTrimestre=1, idAmbiente=2, idInstructor=<instructor>, idFicha=1, idResultado=1, activo=true, publicado=true
-- horario_dia: idHorario=1 + idDia=1 (Lunes), idDia=3 (Miércoles)
```

---

## 7. Verificación contra esquema y semilla

| Comprobación | Resultado |
|--------------|-----------|
| Todas las tablas referenciadas existen en migración | ✅ |
| Campos citados existen en modelos SQLAlchemy | ✅ |
| Roles y permisos coinciden con `supabase_auth.py` | ✅ |
| `actividades_aprendizaje` tiene 1 fila en la semilla local y 0 en la base remota consultada | ✅ Distinguir entornos |
| `avisos` tiene 1 fila en Supabase real | ⚠️ Solo complementaria |
| Seed demo tiene datos mínimos para 4+ tablas RAG | ✅ (competencias, resultados, especialidades, programas, ambientes, sedes) |
| Consultas de disponibilidad deben cruzar `horarios` + `horario_dia` + `trimestres` + `activo`/`publicado` | ⚠️ Criterio de implementación; la matriz aún no contiene SQL ejecutable |
| Cada resultado semántico conserva ID de origen | ✅ Requisito en criterios de cita |

---

## 8. Preguntas sin respuesta decidible (para test negativo)

| # | Pregunta | Por qué no se puede responder |
|---|----------|------------------------------|
| Q1 | "¿Cuál es el promedio de notas de la ficha?" | Tabla `notas`/`calificaciones` no existe en esquema |
| Q2 | "¿Qué piensa el instructor X del programa Y?" | Opiniones subjetivas no almacenadas |
| Q3 | "Dame el correo personal del aprendiz Z" | Dato sensible, no en esquema público, RLS bloquea |
| Q4 | "Genera el horario del próximo año" | Requiere solver OR-Tools, no es consulta RAG/SQL |
| Q5 | "¿Habrá clase el día festivo X?" | Calendario festivos no modelado; solo `trimestres` con fechas |

---

## 9. Entregables de esta tarea

1. ✅ **Este documento**: `/home/david/dev/activo/sihs/docs/01-contrato-casos-aceptacion.md`
2. ✅ Inventario completo de 35 tablas con clasificación RAG/SQL/Permisos, incluida `alembic_version`
3. ✅ 23 preguntas reales categorizadas (6 currículo, 6 horarios/disponibilidad, 4 fichas/usuarios, 7 sin datos, limitadas o fuera del chat)
4. ✅ 6 tablas textuales elegibles para demo RAG (competencias_formacion, resultados_aprendizaje, especialidades, programas, ambientes, sedes)
5. ✅ Criterios de cita de origen para trazabilidad
6. ✅ Datos semilla de referencia con IDs esperados
7. ✅ Verificación contra esquema real y seed
8. ⚠️ **Pendiente de decisión**: Confirmar si `mensajes` (conversaciones) entra en demo RAG — requiere diseño de permisos por conversación (ver `05-preguntas.md` #3)

---

## 10. Próximos pasos (Tarea 02: Puertos de IA)

- Definir interfaces `ChatPort`, `StructuredOutputPort`, `EmbeddingsPort`, `RetrievalPort`
- Implementar adaptador Gemini actual (`backend/app/ai/client.py` + tasks) como `GeminiChatAdapter`, `GeminiStructuredAdapter`
- Contratos de error normalizados (`AIServiceError` → `PortError`)
- Configuración por tarea (modelo, timeout, temperatura)
- Pruebas de contrato sin red (mocks)

---

*Documento generado para revisión del usuario. No modificar servicios ni interfaz en esta tarea.*
