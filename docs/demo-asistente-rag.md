# Pruebas reproducibles del asistente académico RAG

**Última comprobación:** 2026-12-07
**Rama:** `feature/asistente-rag`
**Objetivo:** probar el asistente desde la interfaz con un usuario Administrador o Coordinador y contrastar sus resultados con la base local de demo. No se ejecutó ningún reset.

## Estado del entorno

- La rama `feature/asistente-rag` existe en el remoto y contiene la implementación. Se cambió a esta rama desde `test/s6-api-david`; se conservaron el archivo local `SIHS_RAG_GUIA_Y_PENDIENTES_2026-12-06.md` y `backend/.env`.
- Las pruebas focalizadas pasaron: `cd backend; .\.venv\Scripts\python.exe -m pytest tests/test_consultas_estructuradas.py tests/test_rag_relaciones.py tests/test_rag_search.py -q` → **22 passed, 1 warning** (deprecación de `starlette.testclient`).
- PostgreSQL y servicios Supabase locales están activos. Se confirmó que pertenecen al proyecto Supabase `sihs`, configurado también en `supabase/config.toml`.
- Se ejecutó el script oficial de demo sin reset. Después, backend (`http://127.0.0.1:8000/api/v1/health`), frontend (`http://127.0.0.1:5173`) y Mailpit (`http://127.0.0.1:8025`) respondieron **HTTP 200**. Mailpit ya estaba activo desde otro checkout WSL (`/home/alejo/src/Develop-SIHS`) y permaneció activo; backend y frontend quedaron levantados desde esta rama.
- El conteo y los registros de ejemplo se consultaron en transacciones PostgreSQL `READ ONLY`, antes y después del arranque. Resultado en ambas: `programas_count=1`; están presentes `DEMO-ADSO`, `DEMO-COMP-01` y `DEMO-ACT-01`.
- Antes del arranque faltaban `sihs_consultas.instructores` y `sihs_private.rag_documentos`. El script de demo creó la vista restringida `sihs_consultas.instructores`; después se aplicó localmente la migración `20261130041607_asistente_rag_vectores.sql`, que creó `sihs_private.rag_documentos` con pgvector. `AI_CONSULTAS_DATABASE_URL` no está escrita en el `backend/.env`: `scripts/demo-up.sh` la genera para el contenedor mediante `scripts/demo-configurar-asistente.py`, sin imprimir su valor.
- `compose.demo.yml` declara `backend`, `frontend` y `mailpit`. Para el backend requiere `DEMO_DATABASE_URL`, `DEMO_SUPABASE_INTERNAL_URL`, `DEMO_SUPABASE_ANON_KEY`, `DEMO_SUPABASE_SERVICE_ROLE_KEY` y `DEMO_AI_CONSULTAS_DATABASE_URL`; el script obtiene las primeras cuatro del Supabase local y genera la conexión restringida para la última. Para contar programas se necesita además el proveedor de chat configurado. No hacen falta embeddings.
- La overlay `compose.demo.ai.yml` configura chat `gemini`, embeddings `ollama`, modelo `bge-m3`, dimensión 1024 y `AI_EMBEDDINGS_BASE_URL=http://host.docker.internal:11434`. La clave Gemini solo se conserva en `backend/.env`; no se registra aquí.
- La migración vectorial se aplicó sin `reset` con el CLI local apuntado explícitamente a `127.0.0.1:54322`. Después se confirmó PostgreSQL `postgres`, la extensión `vector`, la tabla `sihs_private.rag_documentos`, 1 programa y 1 actividad.
- Ollama corre en Docker como `sihs-ollama`, expuesto únicamente en `127.0.0.1:11434`. Se descargó `bge-m3:latest` y se verificó que devuelve vectores de 1024 dimensiones.
- En el primer intento WSL rechazó `scripts/demo-up.sh` por finales CRLF (`set: pipefail\r`). Se añadió `.gitattributes` con LF para `Makefile` y `scripts/*.sh`, y la copia actual conserva esos finales. La comprobación de diff ignorando CR no encuentra cambios de contenido en esos archivos.
- Para lanzar la demo desde Windows se necesita Bash/WSL y `make`. El arranque oficial ejecuta `supabase start`, configura el rol de lectura, levanta Compose y aplica migraciones/alembic. No ejecuta `reset`, elimina filas ni modifica datos de demostración.

## Recorrido implementado

1. `frontend/src/components/AsistenteConsulta.tsx` envía `{ pregunta, historial }` mediante `apiPost('/asistente-rag/preguntar', ..., 120000)`.
2. `frontend/src/routes/AppRouter.tsx` protege `/busqueda-academica` para roles de gestión; `backend/app/api/v1/asistente_rag.py` protege `/api/v1/asistente-rag/preguntar` con `require_lectura_catalogo` (Administrador o Coordinador).
3. Si está configurada `AI_CONSULTAS_DATABASE_URL`, el endpoint pide un plan al chat. `backend/app/ai/consultas_estructuradas.py` valida el JSON con `Plan`/`Filtro`, limita tablas, campos, filtros y relaciones, y rechaza conteos con uniones.
4. `ejecutar()` compara host y base de datos con `DATABASE_URL`, exige PostgreSQL, comprueba privilegios, fija transacción de solo lectura y timeout de 5 segundos. Para contar programas compila un `SELECT count(*) FROM public.programas` parametrizado por SQLAlchemy. No usa embeddings para ese conteo.
5. Si el plan no puede resolver la pregunta, el endpoint deriva a `rag_search.py`; la ruta semántica necesita embeddings e índice vigente en `sihs_private.rag_documentos`.

## Casos

| ID | Pregunta / rol | Resultado esperado | Resultado obtenido | Estado |
|---|---|---|---|---|
| RAG-01 | «¿Cuántos programas hay?» — Administrador | **1** en la base de demo observada. Respuesta estructurada esperada: `Cantidad de registros en programas: 1 [1].` | **Aprobada desde `/busqueda-academica`**: `Cantidad de registros en programas: 1 [1].` Fuente: `programas`, registro `consulta`, `Conteo calculado en la base. Filtros: []`. La consulta SQL de solo lectura, antes y después del arranque, también devolvió **1**. | **Aprobada** |
| RAG-02 | «¿Qué competencias tiene el programa DEMO-ADSO?» — Administrador | Relación existente `DEMO-ADSO` → `DEMO-COMP-01: Construir componentes de software`. | **Fallida desde `/busqueda-academica`:** el asistente respondió exactamente «No se encontraron registros con esos filtros.». La consulta de solo lectura confirmó la vinculación esperada: 1 competencia (`DEMO-COMP-01`, «Construir componentes de software») asociada a `DEMO-ADSO`. | **Fallida** |
| RAG-03 | «¿Qué tarea consiste en desarrollar y verificar el funcionamiento de la programación de horarios?» — Administrador | Recuperar por significado `DEMO-ACT-01: Construir y probar el flujo de horarios`. | **Fallida desde `/busqueda-academica`:** el asistente respondió como conversación general: «No he consultado la base de datos ni cuento con registros específicos de SIHS sobre este tema». La interfaz mostró `Respuesta general · sin consulta a la base de SIHS` y no mostró fuentes. La actividad existe y está indexada, pero esta prueba del recorrido completo no llegó a una respuesta basada en la recuperación semántica. Por ello la búsqueda semántica completa sigue **sin validar**. | **Fallida** |

### Consulta de referencia ejecutada

Se ejecutó dentro de `BEGIN TRANSACTION READ ONLY` contra el contenedor `supabase_db_sihs`:

```sql
SELECT count(*) FROM public.programas;
```

Resultado: `1`. Tras el arranque también se confirmó que existe `sihs_consultas.instructores` y el índice `sihs_private.rag_documentos` contiene la actividad indexada con `bge-m3`. Se verificaron los tres códigos de demo de la tabla anterior. No se leyó ni imprimió ningún valor de credenciales.

Se hizo además una comprobación de relación de solo lectura:

```sql
SELECT p."codigoPrograma", c.codigo, c.descripcion
FROM public.programas p
JOIN public.competencias_formacion c ON c."idPrograma" = p."idPrograma"
WHERE p."codigoPrograma" = 'DEMO-ADSO';
```

Resultado esperado observado en la base:

```text
DEMO-ADSO | DEMO-COMP-01 | Construir componentes de software
```

Pregunta probada desde la interfaz: «¿Qué competencias tiene el programa DEMO-ADSO?».
Rol: Administrador.
Respuesta obtenida: «No se encontraron registros con esos filtros.»
Comparación: **no coincide** con los datos de la demo. Existe exactamente una competencia vinculada al programa consultado.

Se probó luego RAG-03 desde la interfaz con el rol Administrador.

Pregunta probada:

```text
¿Qué tarea consiste en desarrollar y verificar el funcionamiento de la programación de horarios?
```

Respuesta obtenida: el asistente indicó que no había consultado la base de datos y que no podía confirmar registros específicos de SIHS. La interfaz marcó la respuesta como general (`sin consulta a la base de SIHS`) y no presentó fuentes.

Comprobación disponible sobre el índice y la descripción:

```text
Actividad esperada: DEMO-ACT-01 | Construir y probar el flujo de horarios
Vector indexado: DEMO-ACT-01 | Construir y probar el flujo de horarios | Práctica
Modelo/dimensión: bge-m3 / 1024
Recuperación directa preparada: una comprobación de búsqueda semántica encontró la actividad
Resultado obtenido desde la interfaz: conversación general, sin consulta a la base ni fuentes
Estado de RAG-03: fallida
Estado de la búsqueda semántica completa: sin validar
```

El primer intento desde PowerShell no conservó las comillas de identificadores PostgreSQL al pasar SQL mediante `psql -c`; se corrigió enviando el bloque SQL por stdin. La transacción de verificación final terminó correctamente.

## Inicio reproducible de la demo

1. En Ubuntu/WSL, abrir la carpeta del repositorio y confirmar `git branch --show-current` → `feature/asistente-rag`.
2. Confirmar que Docker, Supabase CLI y `make` están disponibles.
3. Desde la raíz ejecutar:

   ```bash
   make demo-up
   ```

   El script ejecuta `supabase start`, obtiene las variables efímeras locales y recrea backend/frontend sin ejecutar `demo-reset` ni `supabase db reset`.
4. Confirmar las URLs:
   - Frontend: `http://127.0.0.1:5173`
   - Salud de API: `http://127.0.0.1:8000/api/v1/health`
   - Mailpit: `http://127.0.0.1:8025`
5. Abrir `http://127.0.0.1:5173/busqueda-academica`.
6. Iniciar sesión con el usuario ficticio Administrador descrito en `DEMO_LOCAL.md`. No registrar la contraseña ni secretos en este documento.

Para RAG-03, además, el entorno debe tener la tabla vectorial, Ollama con `bge-m3`, la overlay `compose.demo.ai.yml` aplicada y la actividad indexada:

```bash
docker exec sihs-ollama ollama pull bge-m3
wsl -d Ubuntu -e bash -lc 'cd /mnt/c/Users/aleja/Documents/Alejo/SENA/PROYECTO/SIHS && eval "$(supabase status -o env)" && supabase migration up --include-all'
docker exec -i sihs-demo-backend-1 python -m scripts.indexar_rag actividades_aprendizaje
```

Nota: `supabase migration up --include-all` debe usarse solo contra el stack local confirmado en `127.0.0.1:54322`. No añadir `--remote`. En esta revisión encontró una migración posterior ya aplicada parcialmente; no hubo reset ni pérdida de datos.

## Reproducción de RAG-01

- **Ubicación:** `/busqueda-academica`
- **Rol:** Administrador
- **Pregunta exacta:** `¿Cuántos programas hay?`
- **Resultado esperado:** `1`
- **Respuesta obtenida:** `Cantidad de registros en programas: 1 [1].`
- **Cómo se comprobó:** la interfaz mostró esa respuesta y una fuente `programas, registro consulta`. Una consulta `READ ONLY` ejecutó `SELECT count(*) FROM public.programas;` y obtuvo `1`.
- **Estado:** aprobada.

## Reproducción de RAG-02

- **Ubicación:** `/busqueda-academica`
- **Rol:** Administrador
- **Pregunta exacta:** `¿Qué competencias tiene el programa DEMO-ADSO?`
- **Resultado esperado:** `DEMO-COMP-01 — Construir componentes de software`
- **Respuesta obtenida:** `No se encontraron registros con esos filtros.`
- **Cómo se comprobó:** una consulta `READ ONLY` unió `programas` con `competencias_formacion` por `idPrograma` y obtuvo exactamente una fila: `DEMO-ADSO | DEMO-COMP-01 | Construir componentes de software`.
- **Estado:** fallida.

## Reproducción de RAG-03

- **Ubicación:** `/busqueda-academica`
- **Rol:** Administrador
- **Pregunta exacta:** `¿Qué tarea consiste en desarrollar y verificar el funcionamiento de la programación de horarios?`
- **Resultado esperado:** que el asistente recupere por significado `DEMO-ACT-01 — Construir y probar el flujo de horarios` y lo cite.
- **Respuesta obtenida:** indicó que no había consultado la base de datos y que no podía confirmar registros específicos de SIHS. La interfaz marcó `Respuesta general · sin consulta a la base de SIHS`; no presentó fuentes.
- **Cómo se comprobó:** en PostgreSQL existen `DEMO-ACT-01` y su descripción. El registro está indexado en `sihs_private.rag_documentos` con modelo `bge-m3` y dimensión 1024. Una comprobación directa de recuperación encontró el registro, pero no se confirmó que la pregunta desde la interfaz siguiera ese recorrido hasta una respuesta basada en fuentes.
- **Estado:** fallida; la búsqueda semántica completa sigue sin validar.
