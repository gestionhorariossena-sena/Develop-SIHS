## ¿Qué prueba este PR?

Contrasta las respuestas reales de FastAPI con PostgreSQL de pruebas contra los
escenarios de `Mi horario`. Verifica lista con datos, lista vacía, períodos
vacíos, respuestas `404` y `422`, encabezados y cuerpo JSON. Corrige el doble
E2E de S5 para responder también `GET /usuarios/me/periodos-horario`; la ruta
faltante se observó en la prueba de Playwright y se confirmó como `200 []`
contra el backend y PostgreSQL.

## Capas

- **Capa del autor esta semana**: Front
- **Capa del revisor esta semana**: Pendiente de asignación por el equipo; debe ser distinta (API, BD o E2E).

## Checklist

- [x] Los tests siguen el patrón AAA (Arrange, Act, Assert)
- [x] Los nombres de los tests describen el comportamiento esperado
- [ ] Hice fallar cada test al menos una vez para comprobar que detecta el error
- [x] Los tests pasan en local
- [x] No hay credenciales ni datos reales en los tests

Se ejecutó mutación rojo/verde para el caso de mensaje `422`; no se afirma que
cada prueba individual haya tenido una mutación propia.

## ¿Cómo lo ejecuto?

Desde la raíz del repositorio, iniciar la base desechable:

```powershell
docker compose -f backend/tests/docker-compose.postgres.yml up -d --wait
```

Ejecutar la integración PostgreSQL:

```powershell
Set-Location backend
$env:SIHS_TEST_DATABASE_URL = "postgresql+psycopg://sihs_test:sihs_test_only@127.0.0.1:55440/sihs_test"
.\.venv\Scripts\python.exe -m pytest tests/test_s6_front_contract_dayana.py -v
$testExit = $LASTEXITCODE
Remove-Item Env:SIHS_TEST_DATABASE_URL
Set-Location ..
if ($testExit -ne 0) { exit $testExit }
```

Ejecutar los escenarios E2E de Dayana:

```powershell
pnpm --dir e2e exec playwright test --config playwright.config.ts tests/s5-red-dayana.spec.ts --workers=1
```

El comando E2E supone que están instaladas las dependencias de `e2e/` y
Chromium de Playwright. Para apagar la base local al terminar, sin borrar su
volumen:

```powershell
docker compose -f backend/tests/docker-compose.postgres.yml down
```
