# Informe de pruebas — Semana 6, Dayana

**Fecha:** 2026-12-03

**Rama personal:** `test/s6-front-dayana`

**Base:** `semana-6`
**Ángulo asignado:** Front — contrastar contratos de API reales con los dobles/handlers de S5.

## Alcance

Se probaron las respuestas reales de FastAPI conectada a la PostgreSQL
desechable `sihs_test` para flujos relacionados con **Mi horario**. La suite
usa `TestClient` contra la aplicación real, autenticación Supabase simulada y
PostgreSQL local; no usa cuentas, tokens ni datos institucionales.

También se ejecutaron los tres escenarios Playwright ya existentes de
`e2e/tests/s5-red-dayana.spec.ts`. Estos conservan la red simulada mediante
`page.route`; no son una prueba del navegador conectado directamente a
PostgreSQL.

## Trabajo realizado

- Se creó `backend/tests/test_s6_front_contract_dayana.py` con cinco pruebas
de integración.
- Los casos preparan datos sintéticos por prueba y limpian las tablas antes y
después mediante `TRUNCATE ... RESTART IDENTITY CASCADE` en la base de pruebas.
- Se añadió en el doble de `e2e/tests/s5-red-dayana.spec.ts` la ruta
`GET /usuarios/me/periodos-horario`, que devuelve `[]`.
- Se verificó la respuesta de esa ruta contra el backend y PostgreSQL antes de
añadir el handler.
- No se modificó código de producción.

## Contratos comprobados

| Solicitud | Respuesta real observada |
|---|---|
| `GET /api/v1/usuarios/me/horarios` con un horario publicado | `200`, JSON array; contiene el bloque, sus días y los campos usados por la interfaz. |
| La misma lista sin horarios publicados | `200`, JSON `[]`. |
| `GET /api/v1/usuarios/me/periodos-horario` sin períodos publicados | `200`, JSON `[]`. |
| `GET /api/v1/usuarios/me/horarios` con solo `fechaInicio` | `422`, `{"detail":"fechaInicio y fechaFin deben enviarse juntas."}`. |
| `GET /api/v1/horarios/{id}` con ID inexistente | `404`, `{"detail":"Horario no encontrado"}`. |

El E2E previo no tenía preparado `/usuarios/me/periodos-horario`; el test lo
registraba como ruta no preparada (respuesta `501`). Se añadió el handler
faltante, usando la lista vacía que se verificó contra el endpoint real.

## Evidencia de ejecución

Base local de pruebas: `backend/tests/docker-compose.postgres.yml`, PostgreSQL
16 en `127.0.0.1:55440`. El servidor FastAPI también se inició localmente con
`DATABASE_URL` apuntando a `sihs_test`; `/api/v1/health` y
`/api/v1/health/ready` respondieron `200` (`database: ok`). Las pruebas
autenticadas usaron `TestClient` con `fake_supabase`, no credenciales reales.

| Comando | Resultado |
|---|---|
| `$env:SIHS_TEST_DATABASE_URL="postgresql+psycopg://sihs_test:sihs_test_only@127.0.0.1:55440/sihs_test"; .\.venv\Scripts\python.exe -m pytest tests/test_s6_front_contract_dayana.py -v` desde `backend/` | Exit code `0`; **5 passed**, 0 failed. Una advertencia deprecada de Starlette/httpx. |
| `pnpm --dir e2e exec playwright test --config playwright.config.ts tests/s5-red-dayana.spec.ts --workers=1` desde la raíz | Exit code `0`; **3 passed**. |
| Integración PostgreSQL combinada (`test_real_postgres.py` + `test_s6_front_contract_dayana.py`) ejecutada dos veces seguidas sin cambios entre corridas | Exit code `0` en ambas; **7 passed** por corrida. |
| El mismo Playwright rerun después de configurar la URL por IPv4 (`127.0.0.1`) | Exit code `0`; **3 passed**. |

### Mutante rojo / restauración verde

Se cambió temporalmente en el doble E2E el `detail` del escenario `422` por
`"Mutante: periodo válido"`. El test de navegador falló como se esperaba: no
encontró el mensaje `"El período solicitado no es válido."`. Se restauró el
`detail` original y se añadió el handler faltante de períodos. La suite final
pasó **3/3**.

El mutante fue temporal y no quedó en el árbol de trabajo. Esta evidencia
corresponde a un caso; no se afirma que cada prueba individual haya tenido una
mutación propia.

## Limitaciones y pendientes de equipo

- La prueba de fuego grupal completa (`down -v`, recrear la base y ejecutar la
suite dos veces) todavía depende de fusionar los cuatro PR individuales. Sí se
verificó localmente la repetición inmediata de la suite de integración con
PostgreSQL: **7/7 pasó en ambas corridas**, sin cambios entre corridas.
- La suite Playwright prueba el comportamiento de la interfaz con `page.route`;
la conexión real a PostgreSQL se valida en la suite pytest con `TestClient`.
- El revisor cruzado S6 de Dayana no está especificado en el reparto
consultado; debe asignarse antes de solicitar aprobación.

## Veredicto

```text
environment:
  docker: AVAILABLE — Docker Engine 29.9.3
  node: AVAILABLE — v26.3.0
  playwright: AVAILABLE — Chromium instalado para Playwright
  infra-tier: PRIMARY(Docker-based) — PostgreSQL 16 desechable local
  browser-tier: PRIMARY(Playwright) — escenarios de S5 ejecutados
startup: PASS — uvicorn en 127.0.0.1:8001; health y readiness respondieron 200
integration: PASS — exit_code: 0; passed: 7, failed: 0, skipped: 0 en ambas corridas; FastAPI + PostgreSQL real
e2e: PASS — exit_code: 0; passed: 3, failed: 0; UI con page.route; no conectada directamente a PostgreSQL
overall: PASS — alcance individual de Dayana validado; prueba de fuego grupal pendiente
```
