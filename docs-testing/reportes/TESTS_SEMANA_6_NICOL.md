# Semana 6 — Nicol: integración de BD real

Fecha: 2026-12-03. Rama: test/s6-bd-nicol. PR [#254](https://github.com/gestionhorariossena-sena/Develop-SIHS/pull/254). Capa: BD.

## Alcance

27 casos de integración de HorarioRepository en PostgreSQL 16 Alpine, sin mocks del DAO. Entorno local CachyOS, Python 3.14.10, pytest 9.1.1, SQLAlchemy 2.1.9. Se usa SIHS_TEST_DATABASE_URL y el Compose exclusivo de pruebas (127.0.0.1:55440, sihs_test), con guardas de conexión. Cada caso genera sus datos y usa transacción externa y savepoints; se revierte al finalizar incluso si el DAO hace commit. La fixture compartida elimina las tablas del modelo en una sola sentencia al iniciar y finalizar, sin CASCADE.

| Grupo | Casos |
|---|---:|
| CRUD, días, filtros, relaciones, solapes y resultados repetidos | 5 |
| NOT NULL | 12 |
| FK | 6 |
| CHECK de horas | 2 |
| UNIQUE de horario_dia y longitud/UNIQUE de ficha | 2 |
| Total | 27 |

La longitud se verifica en Ficha, ya que Horario no tiene columnas de texto de longitud limitada. Las restricciones se verifican mediante SQLSTATE real.

## Ejecuciones locales reportadas por Nicol

| Corrida | Resultado | Tiempo |
|---|---|---:|
| Inicial antes de corregir limpieza | 27 passed, 1 error de teardown | 3.45 s |
| Primera tras corrección | 27 passed, 1 warning | 2.94 s |
| Segunda | 27 passed, 1 warning | 2.45 s |
| Prueba de fuego individual 1 | 27 passed, 1 warning | 3.14 s |
| Prueba de fuego individual 2 | 27 passed, 1 warning | 2.84 s |

Advertencia no bloqueante: StarletteDeprecationWarning de TestClient/httpx.

## Hallazgos y correcciones

- Importación de fixture: tests es un paquete; se corrigió a tests.test_real_postgres (3f83b50).
- CircularDependencyError durante drop_all por FK entre usuarios y lotes_importacion_instructores. Se reemplazó la limpieza por DROP TABLE conjunto de tablas del modelo, sin CASCADE y conservando la guarda local (a6ade30). Las cuatro corridas completas posteriores no presentaron errores. No se cambiaron los modelos productivos.
- Este hallazgo es de infraestructura de testing, no un HTTP 500. No se afirma un fallo API reproducido; el hallazgo API/MSW grupal queda pendiente de coordinación.

## Mutación real

En buscar_solapes se comentó temporalmente Horario.activo.is_(True). test_solapes_join_filtros_y_orden falló por AssertionError: devolvió [1, 2, 3] en vez de [1, 2], incluyendo un horario inactivo. Rojo: 1 failed en 1.36 s. Se restauró el archivo y se verificó git diff HEAD vacío para ese archivo. Verde: 1 passed en 1.15 s. No se sube el código mutado.

## Reproducción

Desde la raíz: docker compose -f backend/tests/docker-compose.postgres.yml up -d --wait. Desde backend, instalar requirements.txt, definir SIHS_TEST_DATABASE_URL con la conexión desechable del Compose y ejecutar python -m pytest tests/test_s6_bd_nicol.py -v dos veces. Para prueba de fuego individual, detener exclusivamente ese Compose con down -v y volver a levantar antes de las dos corridas. No usar producción ni ejecutar suites en paralelo contra la misma instancia.

## Evidencias publicadas

Los ocho registros se publicaron en el commit `dc2e6f3`, bajo [evidencias-s6-nicol](./evidencias-s6-nicol/):

| Archivo | Evidencia |
|---|---|
| [hallazgo-limpieza-fk.txt](./evidencias-s6-nicol/hallazgo-limpieza-fk.txt) | Error inicial de teardown |
| [primera-ejecucion.txt](./evidencias-s6-nicol/primera-ejecucion.txt) | 27 aprobadas |
| [segunda-ejecucion.txt](./evidencias-s6-nicol/segunda-ejecucion.txt) | 27 aprobadas |
| [mutante-diff.txt](./evidencias-s6-nicol/mutante-diff.txt) | Cambio temporal del filtro activo |
| [mutante-rojo.txt](./evidencias-s6-nicol/mutante-rojo.txt) | Fallo esperado |
| [mutante-verde.txt](./evidencias-s6-nicol/mutante-verde.txt) | Restauración comprobada |
| [prueba-fuego-1.txt](./evidencias-s6-nicol/prueba-fuego-1.txt) | Primera corrida tras recrear BD |
| [prueba-fuego-2.txt](./evidencias-s6-nicol/prueba-fuego-2.txt) | Segunda corrida sin cambios |

## Estabilización transversal de CI

Además del alcance BD se corrigieron 8 fallos backend y 11 frontend detectados durante el PR. No se redujeron umbrales ni se deshabilitaron pruebas. Cambios relevantes para revisión:

- Workflow PostgreSQL incluye explícitamente los 27 casos nuevos además de los 2 preexistentes.
- Backend: contratos CSV de alta de instructores, datos del asistente, texto vigente de correo y recuperación del puerto de transporte SMTP para los dobles S5, conservando el modo demo.
- Frontend: navegación contextual del drawer, refresco de auditoría después de modificar un horario, eliminación segura de fichas con previsualización, confirmación y permiso de administrador. Las rutas legadas conservan las vistas independientes presentes en el router; se adaptaron las pruebas a ese contrato. Se pide revisión explícita del equipo de esta decisión y de los cambios productivos fuera de BD.
- Cobertura: 11 casos unitarios adicionales de catálogo (ambientes, coordinaciones, guías), 2 casos de eliminación segura y 9 casos de edición de bloques, publicación por lote, controles y presentación. Son pruebas adicionales, no se cuentan como integración BD.
- Corrección final de selector accesible en ControlesProgramacion.test.tsx: `1cf649e`.

## Validación oficial (2026-12-04)

Commit de código validado: `1cf649ed9d2844ccaab14b178bfa406b3d2f7137`.

- [CI #1470](https://github.com/gestionhorariossena-sena/Develop-SIHS/actions/runs/47407197772): success.
- [Tests and coverage #407](https://github.com/gestionhorariossena-sena/Develop-SIHS/actions/runs/47407197796): success.
- [Backend pytest](https://github.com/gestionhorariossena-sena/Develop-SIHS/actions/runs/47407197796/job/145300814398): 568 passed, 37 skipped, 1 warning, 66.78 s; cobertura 84.34%.
- [PostgreSQL integration](https://github.com/gestionhorariossena-sena/Develop-SIHS/actions/runs/47407197796/job/145300814547): 29 passed, 1 warning, 1.23 s (27 nuevos y 2 existentes).
- [Frontend](https://github.com/gestionhorariossena-sena/Develop-SIHS/actions/runs/47407197796/job/145300813688): lint/build/test aprobados, 65 archivos, 466 pruebas aprobadas.

| Métrica | Umbral heredado | CI | Frontend local (2026-12-05) |
|---|---:|---:|---:|
| Backend global | 84% | 84.34% | — |
| Frontend sentencias | 76.73% | 80.10% | 80.10% |
| Frontend ramas | 64.85% | 69.02% | 69.11% |
| Frontend funciones | 73.89% | 74.76% | 74.76% |
| Frontend líneas | 79.59% | 84.39% | 84.39% |

La corrida local frontend reportada por Nicol: 466/466, 65/65 archivos, 248.81 s. Advertencia experimental localStorage no bloqueante. La pequeña diferencia de ramas local/CI se registra sin sustituir el valor oficial. Los 37 skips de la suite backend ordinaria no equivalen a fallos; la integración tiene un job separado. No sumar los jobs duplicados como pruebas únicas.

## Cierre individual y condiciones grupales

- [x] Rotación API (S5) a BD (S6).
- [x] 27 casos de integración aislados y rollback.
- [x] Mutación real detectada y restaurada.
- [x] Dos corridas individuales tras recrear la BD.
- [x] Evidencias publicadas e informe actualizado.
- [x] PR individual a semana-6 y CI verde en el commit de código indicado.
- [ ] Revisión cruzada independiente de otra capa y nueva comprobación de CI del commit documental.
- [ ] Fusión individual por el equipo.
- [ ] Hallazgo API 500/MSW del grupo, prueba de fuego grupal en otro equipo tras los cuatro merges, medición de cobertura sin SIHS_TEST_DATABASE_URL, PR exclusivo de umbrales y PR final semana-6 → develop.

No se afirma que el hallazgo de infraestructura sea un HTTP 500 ni que la prueba individual sustituya la grupal. No se registra una aprobación ajena sin evidencia. Los resultados locales proceden de terminal compartida por Nicol; los resultados CI se contrastaron con registros oficiales.
