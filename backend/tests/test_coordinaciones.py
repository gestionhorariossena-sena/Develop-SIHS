"""S6 (Edith): el servicio ya estaba probado, pero el router -- el enlace
HTTP real (auth por rol, 404 cuando no existe) -- nunca se ejecutaba desde
ningún test."""


def test_crear_coordinacion_como_admin(client, autenticar_como):
    _, headers = autenticar_como("Administrador")

    respuesta = client.post(
        "/api/v1/coordinaciones/", json={"nombreCoordinacion": "Coordinación Académica"}, headers=headers
    )

    assert respuesta.status_code == 200
    cuerpo = respuesta.json()
    assert cuerpo["nombreCoordinacion"] == "Coordinación Académica"
    assert "idCoordinacion" in cuerpo


def test_listar_coordinaciones_con_rol_de_lectura(client, autenticar_como):
    _, headers_admin = autenticar_como("Administrador")
    client.post("/api/v1/coordinaciones/", json={"nombreCoordinacion": "Coordinación 1"}, headers=headers_admin)

    _, headers_coordinador = autenticar_como("Coordinador")
    respuesta = client.get("/api/v1/coordinaciones/", headers=headers_coordinador)

    assert respuesta.status_code == 200
    assert len(respuesta.json()) == 1


def test_obtener_coordinacion_inexistente_da_404(client, autenticar_como):
    _, headers = autenticar_como("Administrador")

    respuesta = client.get("/api/v1/coordinaciones/999", headers=headers)

    assert respuesta.status_code == 404
    assert respuesta.json()["detail"] == "Coordinación no encontrada"


def test_obtener_coordinacion_existente(client, autenticar_como):
    _, headers = autenticar_como("Administrador")
    creada = client.post(
        "/api/v1/coordinaciones/", json={"nombreCoordinacion": "Coordinación 2"}, headers=headers
    ).json()

    respuesta = client.get(f"/api/v1/coordinaciones/{creada['idCoordinacion']}", headers=headers)

    assert respuesta.status_code == 200
    assert respuesta.json()["nombreCoordinacion"] == "Coordinación 2"


def test_actualizar_coordinacion_inexistente_da_404(client, autenticar_como):
    _, headers = autenticar_como("Administrador")

    respuesta = client.put(
        "/api/v1/coordinaciones/999", json={"nombreCoordinacion": "Otra"}, headers=headers
    )

    assert respuesta.status_code == 404


def test_actualizar_coordinacion_existente(client, autenticar_como):
    _, headers = autenticar_como("Administrador")
    creada = client.post(
        "/api/v1/coordinaciones/", json={"nombreCoordinacion": "Antes"}, headers=headers
    ).json()

    respuesta = client.put(
        f"/api/v1/coordinaciones/{creada['idCoordinacion']}",
        json={"nombreCoordinacion": "Después"},
        headers=headers,
    )

    assert respuesta.status_code == 200
    assert respuesta.json()["nombreCoordinacion"] == "Después"


def test_eliminar_coordinacion_inexistente_da_404(client, autenticar_como):
    _, headers = autenticar_como("Administrador")

    respuesta = client.delete("/api/v1/coordinaciones/999", headers=headers)

    assert respuesta.status_code == 404


def test_eliminar_coordinacion_existente(client, autenticar_como):
    _, headers = autenticar_como("Administrador")
    creada = client.post(
        "/api/v1/coordinaciones/", json={"nombreCoordinacion": "Para borrar"}, headers=headers
    ).json()

    respuesta = client.delete(f"/api/v1/coordinaciones/{creada['idCoordinacion']}", headers=headers)

    assert respuesta.status_code == 200
    assert respuesta.json() == {"mensaje": "Coordinación eliminada"}
    assert client.get(f"/api/v1/coordinaciones/{creada['idCoordinacion']}", headers=headers).status_code == 404
