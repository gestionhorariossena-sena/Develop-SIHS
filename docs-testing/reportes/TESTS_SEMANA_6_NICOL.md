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

## Evidencia y cierre

Los ocho archivos locales fueron listados por Nicol en docs-testing/reportes/evidencias-s6-nicol/; su subida y revisión de contenido están pendientes al redactar este informe. Resultados tomados de las salidas de terminal compartidas, no de una ejecución independiente de ChatGPT. La prueba de fuego grupal, cobertura de cierre, revisión cruzada y CI quedan pendientes; no se considera fusionado ni cerrado el PR.
