# Semana 6 — Guía de trabajo y pruebas

La consigna oficial está en [la matriz de rotación](../docs/matriz-rotacion.md),
sección **Semana 6**. Esta guía resume el reparto, la secuencia de trabajo y
los comandos locales; no reemplaza esa matriz ni afirma que las pruebas ya se
ejecutaron.

## Reparto

| Integrante | Capa en S5 | Capa en S6 | Trabajo asignado |
|---|---|---|---|
| Nicol | API | BD | Probar los métodos del repositorio/DAO contra PostgreSQL real: filtros, orden, `JOIN` y restricciones de tabla. |
| David | BD | API | Probar uno o dos endpoints contra PostgreSQL real, verificar persistencia y comprobar respuestas al violar restricciones. |
| Dayana | E2E | Front | Comparar las respuestas reales del backend con los dobles/handlers de frontend de S5; corregir diferencias y añadir pruebas por cada caso nuevo. |
| Edith | Front | E2E | Ejecutar al menos dos flujos E2E contra backend y PostgreSQL de pruebas, creando y limpiando sus propios datos. |

Cada integrante debe aportar **al menos tres pruebas de integración**, preparar
datos propios por prueba, no depender de IDs de otros casos y documentar cómo se
limpian los datos. No guardar credenciales en archivos de prueba. Si se observa
un `500` ante una restricción de entrada, registrar el caso y coordinar la
corrección del contrato con el equipo responsable.

## Trabajo de Dayana

1. Identificar los dobles o handlers de frontend que respondan al endpoint bajo
   prueba. En S5 existe el flujo de `Mi horario` en
   `e2e/tests/s5-red-dayana.spec.ts`; sus respuestas son interceptadas con
   `page.route`. También hay pruebas MSW del cliente HTTP en
   `frontend/tests/unit/services/api.msw.test.ts`. No asumir que esos dos
   archivos prueban el mismo contrato.
2. Levantar el backend contra la base PostgreSQL **desechable** de pruebas y
   observar el status, encabezados y cuerpo JSON reales. Comparar la respuesta
   con cada doble relevante: lista, `404`, `422` y cualquier otro error que se
   reproduzca.
3. Añadir al menos tres pruebas de integración, cada una con datos propios.
   Cambiar un doble solamente si se demuestra que no coincide con la respuesta
   real. No introducir errores o restricciones hipotéticos.
4. Si aparece una respuesta `500` que revela una restricción sin manejar,
   documentarla y coordinar la corrección con el responsable del backend; la
   matriz pide además una prueba unitaria de límite.
5. Ejecutar un mutante temporal (por ejemplo, alterar una respuesta esperada o
   su filtro), guardar la salida roja, restaurarlo y guardar la salida verde.
   Nunca dejar ni subir el mutante activo.
6. Abrir el PR personal hacia `semana-6` cuando los tests, la comparación de
   contratos y la evidencia rojo/verde estén listos. El revisor debe pertenecer
   a otra capa. Usar la plantilla del repositorio y no declarar aprobaciones,
   resultados o hallazgos que no se hayan observado.

## PostgreSQL local de pruebas

La configuración existente es
[`backend/tests/docker-compose.postgres.yml`](../backend/tests/docker-compose.postgres.yml).
Usa PostgreSQL 16 en `127.0.0.1:55440`, separado de la base de desarrollo, con
la base `sihs_test`. El módulo
[`backend/tests/test_real_postgres.py`](../backend/tests/test_real_postgres.py)
rechaza conexiones fuera de esa instancia y se omite si
`SIHS_TEST_DATABASE_URL` no está definida.

Desde PowerShell, en la raíz del repositorio:

```powershell
docker compose -f backend/tests/docker-compose.postgres.yml up -d --wait
$env:SIHS_TEST_DATABASE_URL = "postgresql+psycopg://sihs_test:sihs_test_only@127.0.0.1:55440/sihs_test"
Set-Location backend
python -m pytest tests/test_real_postgres.py -v
Remove-Item Env:SIHS_TEST_DATABASE_URL
Set-Location ..
docker compose -f backend/tests/docker-compose.postgres.yml down
```

Al añadir una suite S6, incluirla explícitamente en el comando de pytest. No
ejecutar la prueba de fuego destructiva (`down -v`, volver a levantar y correr
dos veces) hasta que el equipo haya fusionado los cuatro PR personales, como
indica la matriz. Si Docker no está disponible, la integración con PostgreSQL
real queda pendiente; las pruebas con SQLite o MSW no la sustituyen.

## Cierre grupal

Después de los cuatro PR personales: ejecutar la prueba de fuego en el equipo
designado, correr la suite de integración dos veces seguidas sin cambios entre
corridas, registrar ambas salidas y luego realizar el PR exclusivo de umbrales.
Los mínimos S6 son 70 %, conservando los umbrales heredados superiores. El
cierre de la rama `semana-6` hacia `develop` es un PR grupal separado.
