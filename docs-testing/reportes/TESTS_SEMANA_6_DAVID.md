# Semana 6 — David: integración API con PostgreSQL real

**Capa:** API (rotación desde BD en S5)  
**Rama personal:** `test/s6-api-david`  
**Endpoint probado:** `POST /api/v1/solicitudes-acceso/`  
**Suite:** `backend/tests/test_real_postgres.py`

## Escenarios añadidos

1. Crea una solicitud con `201`, comprueba el Content-Type y vuelve a leerla
   desde una sesión PostgreSQL independiente para verificar su persistencia y
   la relación con el rol.
2. Un rol inexistente responde `404` y no deja una solicitud persistida.
3. Nombre de 151 caracteres y documento de 31 caracteres responden `422`;
   ninguno deja datos persistidos.
4. Una segunda solicitud pendiente con el mismo correo responde `400` y
   PostgreSQL conserva exactamente una fila para ese correo.

Cada test genera su rol y sus datos. El fixture elimina sus notificaciones,
solicitudes y rol al finalizar; no depende del orden de ejecución ni de IDs
fijos. La sesión de integración usa exclusivamente `SIHS_TEST_DATABASE_URL`,
validada contra el PostgreSQL desechable local de puerto `55440`.

## Ejecución

Desde `backend/`, en PowerShell:

```powershell
docker compose -f tests/docker-compose.postgres.yml up -d --wait
$env:SIHS_TEST_DATABASE_URL = "postgresql+psycopg://sihs_test:sihs_test_only@127.0.0.1:55440/sihs_test"
pytest tests/test_real_postgres.py -q
```

**Ejecución local PostgreSQL:** Docker Desktop se inició y la suite se ejecutó
contra el contenedor desechable:

```powershell
docker compose -f tests/docker-compose.postgres.yml up -d --wait
$env:SIHS_TEST_DATABASE_URL = "postgresql+psycopg://sihs_test:sihs_test_only@127.0.0.1:55440/sihs_test"
.\.venv\Scripts\python.exe -m pytest -q tests/test_real_postgres.py
```

Resultado: **7 passed**. Se repitió el comando completo **dos veces
consecutivas**, con **7 passed** en ambas ejecuciones. Esto verifica que los
tests se limpian y no dependen de filas dejadas por la corrida anterior.

## Mutación roja/verde real

Se cambió temporalmente el status del caso de correo duplicado de `400` a
`409` en `backend/app/api/v1/solicitudes_acceso.py`. La prueba falló en el
contrato esperado (`assert 409 == 400`):

```powershell
.\.venv\Scripts\python.exe -m pytest -q tests/test_real_postgres.py::test_api_rechaza_solicitud_pendiente_duplicada_sin_crear_otra
```

Se restauró el código original (`400`) y se repitió el mismo comando:
**1 passed**. El mutante no forma parte del cambio final.

La primera ejecución también detectó que `EmailStr` rechaza el dominio
reservado `.test`; los correos de prueba ahora usan `example.com`. El
`drop_all` del fixture existente falló al limpiar dos tablas con FK circular;
se sustituyó por el reinicio del esquema `public`, solo después de validar la
URL exacta de la base desechable.

Al finalizar, detener el contenedor local sin eliminar volúmenes:

```powershell
docker compose -f tests/docker-compose.postgres.yml down
Remove-Item Env:SIHS_TEST_DATABASE_URL
```
