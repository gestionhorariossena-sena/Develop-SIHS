# SIHS: guía de RAG, conexiones con tablas y pendientes

**Revisión del código local:** 6 de diciembre de 2026, rama `feature/asistente-rag`. Los archivos de esta función aún aparecen como cambios sin confirmar en el árbol de trabajo. Esta guía describe lo observado en el código; no certifica un despliegue productivo.

## 1. Qué significa RAG en SIHS

RAG recupera registros pertinentes de la base antes de pedir al modelo que redacte una respuesta. El asistente actual tiene **tres rutas**:

1. **Consulta estructurada:** el modelo propone un plan JSON restringido; Python lo valida y SQLAlchemy construye una consulta SQL parametrizada. Sirve para listas y conteos de entidades autorizadas. No es búsqueda vectorial.
2. **Búsqueda semántica:** se vectoriza la pregunta con un modelo de embeddings, se compara con vectores guardados en PostgreSQL/pgvector y se recuperan registros cercanos. Se usa para preguntas que el plan estructurado marca como no soportadas, si `AI_EMBEDDINGS_PROVIDER` está configurado.
3. **Búsqueda textual y relaciones explícitas:** sin embeddings, se buscan palabras en catálogos; sin la conexión de consultas estructuradas, unas relaciones curriculares se resuelven mediante código SQLAlchemy fijo.

El modelo de chat redacta a partir de la evidencia recuperada. Las citas `[1]`, `[2]` se verifican contra los registros enviados al modelo. Si la respuesta no respeta el formato o inventa citas, se muestran los registros para revisión. Una respuesta de conversación general se marca como no consultada en la base.

```mermaid
flowchart LR
  UI[AsistenteConsulta] --> API[POST /api/v1/asistente-rag/preguntar]
  API --> AUTH[Autenticación: Administrador o Coordinador]
  AUTH --> PLAN[Plan JSON validado]
  PLAN --> SQL[SQLAlchemy + conexión de solo lectura]
  PLAN -->|no soportado| EMB[Embedding de pregunta]
  EMB --> VEC[(sihs_private.rag_documentos)]
  VEC --> LIVE[Verificación en tabla fuente]
  LIVE --> CHAT[Chat con fuentes]
  SQL --> UI
  CHAT --> UI
```

## 2. Tablas y relaciones

El índice `sihs_private.rag_documentos` tiene clave `(tabla_origen, id_origen, modelo)`, texto `contenido`, hash, dimensión, vector e instante de indexación. **No tiene claves foráneas a las tablas de origen**: `tabla_origen` e `id_origen` son una referencia lógica. Por eso la búsqueda vuelve a leer la fila original y compara el hash antes de entregarla. El índice se carga mediante `backend/scripts/indexar_rag.py`; no se actualiza automáticamente al cambiar catálogos.

| Tabla fuente indexada | Identificador | Texto que entra al vector | Relación real en el esquema |
|---|---|---|---|
| `programas` | `idPrograma` | código, nombre, nivel | padre de `competencias_formacion` y `fichas` |
| `competencias_formacion` | `idCompetencia` | código, descripción | `idPrograma → programas.idPrograma` |
| `resultados_aprendizaje` | `idResultado` | código, descripción | `idCompetencia → competencias_formacion.idCompetencia` |
| `actividades_aprendizaje` | `idActividad` | código, descripción, tipo | `idResultado → resultados_aprendizaje.idResultado` |
| `especialidades` | `idEspecialidad` | nombre, descripción | puente `especialidad_competencia` con competencias |
| `ambientes` | `idAmbiente` | nombre, número, especialidad de sala | `idSede → sedes.idSede` |
| `sedes` | `idSede` | nombre, dirección | padre de ambientes y fichas |

**Límite esencial:** el texto indexado no incluye las claves de relación. Encontrar una actividad y un resultado semánticamente cercanos **no demuestra** que estén relacionados. Las relaciones se comprueban con las FK y consultas explícitas. `rag_relaciones.py` implementa programa → competencias, competencia → resultados y competencia → especialidades; `consultas_estructuradas.py` implementa otras uniones permitidas. La ruta estructurada todavía no cubre actividades, especialidades, ambientes ni sedes.

La ruta estructurada permite `programas`, `competencias`, `resultados`, `fichas`, `trimestres`, `horarios` e `instructores`. `horarios` incluye bloques activos publicados y borradores. `instructores` es una vista interna que expone solo ID, nombre y estado de usuarios con rol Instructor. Los conteos solo admiten una entidad para evitar duplicados de uniones.

## 3. Código que conecta cada etapa

| Etapa | Archivo | Funcionamiento |
|---|---|---|
| Acceso web | `frontend/src/components/AsistenteConsulta.tsx` | Envía pregunta e historial corto al endpoint, muestra respuesta y fuentes. `BusquedaAcademica.tsx` monta la pantalla. |
| Autenticación y decisión de ruta | `backend/app/api/v1/asistente_rag.py` | `require_lectura_catalogo` limita a Administrador/Coordinador. `/buscar` devuelve coincidencias; `/preguntar` decide entre plan, RAG, relaciones fijas y conversación. |
| Proveedores | `backend/app/ai/ports.py` y `adapters/` | La fábrica separa proveedor de chat y embeddings. Ollama/BGE-M3 produce vectores de 1024 dimensiones en la demo; FreeLLMAPI puede servir chat y tiene adaptador de embeddings. |
| Indexación | `backend/app/ai/rag_index.py` | `FUENTES` autoriza columnas. Lee filas, arma texto, calcula SHA-256, vectoriza solo cambios, hace `UPSERT` y borra huérfanos al terminar cada fuente. El script hace commit/rollback por fuente. |
| Búsqueda | `backend/app/ai/rag_search.py` | Calcula embedding de la pregunta, ordena por distancia coseno (`<=>`), exige modelo y dimensión iguales, umbral de similitud 0,35 y comprueba que la fila fuente siga vigente. La alternativa textual usa `ILIKE`. |
| Redacción | `backend/app/ai/rag_answer.py` | Envía hasta 8 fuentes numeradas al chat, exige JSON y valida que las citas correspondan a ellas. |
| SQL autorizado | `backend/app/ai/consultas_estructuradas.py` | Valida `Plan`/`Filtro`, usa glosario y relaciones permitidas, compila SQLAlchemy y ejecuta en transacción de solo lectura con timeout de 5 s y comprobación de privilegios. |
| Base y permisos | `supabase/migrations/20261130041607_asistente_rag_vectores.sql` y las dos migraciones `20261130...asistente_consultas...sql` | Crean tabla privada de vectores, rol de lectura de gestión, políticas y vista de instructores. |

**Ejemplo de recorrido:** “Busca competencias relacionadas con software” → el plan puede declarar `no_soportado` porque la semejanza temática no se expresa fielmente con filtros → BGE-M3 vectoriza la pregunta → pgvector selecciona coincidencias en `rag_documentos` → Python comprueba el hash en `competencias_formacion` → el chat recibe texto e IDs → el usuario ve respuesta y fuentes. En cambio, “¿cuántos programas hay?” debe producir un plan `contar` y un conteo directo de PostgreSQL.

## 4. Qué falta para completar la implementación

| Prioridad | Pendiente verificable | Criterio de terminado |
|---|---|---|
| Alta | Validar un recorrido HTTP real completo con chat disponible, embeddings, índice y datos de demo. La documentación registra cuota/timeout del chat en intentos previos. | Preguntas de conteo, relación y semántica devuelven datos y citas correctas; se registra resultado reproducible. |
| Alta | Convertir el inventario de preguntas en reglas y casos de aceptación actuales. El contrato histórico promete consultas aún no cubiertas. | Matriz pregunta → ruta → tablas/FK → permiso → resultado esperado, con casos negativos. |
| Alta | Definir el ciclo de actualización del índice. Hoy depende de ejecutar el script manualmente. | Reindexación tras cambios o trabajo programado, manejo de fallos, métricas de atraso y procedimiento de cambio de modelo. |
| Alta | Revisar permisos reales de cada entorno antes de habilitar producción. El índice se consulta con la sesión principal; el SQL estructurado usa otra identidad restringida. | Migraciones aplicadas, rol de conexión creado sin privilegios extra, secreto configurado y pruebas de aislamiento por rol. |
| Alta | Precisar relaciones y cálculos no implementados: actividad → resultado, horario → instructor/ambiente, disponibilidad, trimestre vigente y contexto personal. | Consultas deterministas con FK y reglas aprobadas; el asistente se abstiene si faltan datos o la pregunta es ambigua. |
| Media | Consolidar el contrato de recuperación. `AIAdapterFactory.retrieval()` aún lanza `NotImplementedError`; la ruta activa usa `rag_search.py` directamente. | O se implementa el adaptador y se usa, o se retira la interfaz pendiente y se documenta la ruta real. |
| Media | Definir versionado del índice y escala. La clave distingue el nombre del modelo, pero no revisión/preprocesamiento; no hay índice ANN y la indexación lee una tabla entera en memoria. | Política de reindexación al cambiar modelo o texto; medición de volumen/latencia; paginación o lotes si los catálogos crecen. |
| Media | Ampliar pruebas de integración y seguridad. Los tests actuales cubren unidades; falta comprobar flujo completo, permisos cruzados, datos obsoletos, inyección en registros, falta de resultados y fallos del proveedor. | Casos ejecutados con PostgreSQL/pgvector real y endpoint autenticado en demo. |

No se debe abrir el asistente a Instructor o Aprendiz con la política de gestión actual: el rol SQL permite leer todas las filas de los catálogos concedidos y no incorpora pertenencia individual.

## 5. Tabla de estudio y encargos

Esta tabla asigna **temas de estudio y entregables propuestos** para preparar la implementación; no representa tareas creadas en GitHub.

| Persona | Estudiar | Código/tablas que debe seguir | Entregable de estudio |
|---|---|---|---|
| **Nicol** | Indexación y embeddings: texto de origen, hash, dimensión, actualización y borrado. | `rag_index.py`, `indexar_rag.py`, `ollama_embeddings.py`, `rag_documentos`, siete tablas fuente. | Dibujar el flujo de carga y proponer cuándo se reindexa; demostrar un cambio y una eliminación. |
| **Dayana** | Recuperación y respuestas: distancia coseno, umbral, verificación de vigencia, citas y abstención. | `rag_search.py`, `rag_answer.py`, `/buscar`, `/preguntar`, `rag_documentos`. | Preparar tres preguntas semánticas con fuente esperada y dos casos sin evidencia; anotar qué muestra la UI. |
| **Edith** | Relaciones, SQL restringido y permisos. | `rag_relaciones.py`, `consultas_estructuradas.py`, FK curriculares, migraciones del rol y vista `instructores`. | Hacer mapa de FK y matriz de permisos; señalar preguntas que requieren cálculo o relación aún ausente. |
| **David Yun** | Integración de extremo a extremo y operación de demo. | `AsistenteConsulta.tsx`, `asistente_rag.py`, `compose.demo.ai.yml`, `demo-ai-bridge.sh`, tests del asistente. | Ejecutar conteo, relación y consulta semántica autenticados; registrar resultados, errores y pasos reproducibles. |

**Lectura conjunta:** comenzar por `docs/ASISTENTE_CONSULTAS_IA.md`; usar `docs/01-contrato-casos-aceptacion.md` como inventario histórico de preguntas, no como evidencia de que todo funcione. Cada persona debe poder explicar qué tabla aporta el dato, qué código la consulta, qué permiso lo permite y qué referencia llega al usuario.

## 6. Evidencia de esta revisión

Se inspeccionaron los archivos citados y las FK de la migración base de Supabase. Una corrida de pruebas unitarias sin base de datos pasó: **13 passed, 2 deselected** (`test_rag_index.py`, `test_ollama_embeddings.py`, `test_rag_answer.py`, excluyendo endpoints). La corrida más amplia llegó a cinco pruebas y quedó esperando una dependencia de base local; se interrumpió, por lo que **no hay validación integrada nueva** en esta revisión.
