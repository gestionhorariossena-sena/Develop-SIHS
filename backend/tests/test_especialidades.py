"""S6 (Edith): el servicio ya estaba probado, pero el router -- el enlace
HTTP real (auth por rol, 404 cuando no existe) -- nunca se ejecutaba desde
ningún test."""


def test_crear_especialidad_como_admin(client, autenticar_como):
    _, headers = autenticar_como("Administrador")

    respuesta = client.post(
        "/api/v1/especialidades/", json={"nombre": "Backend", "descripcion": "Desarrollo de APIs"}, headers=headers
    )

    assert respuesta.status_code == 200
    cuerpo = respuesta.json()
    assert cuerpo["nombre"] == "Backend"
    assert "idEspecialidad" in cuerpo


def test_listar_especialidades_como_admin(client, autenticar_como):
    _, headers = autenticar_como("Administrador")
    client.post("/api/v1/especialidades/", json={"nombre": "Frontend"}, headers=headers)

    respuesta = client.get("/api/v1/especialidades/", headers=headers)

    assert respuesta.status_code == 200
    assert len(respuesta.json()) == 1


def test_obtener_especialidad_inexistente_da_404(client, autenticar_como):
    _, headers = autenticar_como("Administrador")

    respuesta = client.get("/api/v1/especialidades/999", headers=headers)

    assert respuesta.status_code == 404
    assert respuesta.json()["detail"] == "Especialidad no encontrada"


def test_obtener_especialidad_existente(client, autenticar_como):
    _, headers = autenticar_como("Administrador")
    creada = client.post("/api/v1/especialidades/", json={"nombre": "Datos"}, headers=headers).json()

    respuesta = client.get(f"/api/v1/especialidades/{creada['idEspecialidad']}", headers=headers)

    assert respuesta.status_code == 200
    assert respuesta.json()["nombre"] == "Datos"


def test_actualizar_especialidad_inexistente_da_404(client, autenticar_como):
    _, headers = autenticar_como("Administrador")

    respuesta = client.put("/api/v1/especialidades/999", json={"nombre": "Otra"}, headers=headers)

    assert respuesta.status_code == 404


def test_actualizar_especialidad_existente(client, autenticar_como):
    _, headers = autenticar_como("Administrador")
    creada = client.post("/api/v1/especialidades/", json={"nombre": "Antes"}, headers=headers).json()

    respuesta = client.put(
        f"/api/v1/especialidades/{creada['idEspecialidad']}", json={"nombre": "Después"}, headers=headers
    )

    assert respuesta.status_code == 200
    assert respuesta.json()["nombre"] == "Después"


def test_eliminar_especialidad_inexistente_da_404(client, autenticar_como):
    _, headers = autenticar_como("Administrador")

    respuesta = client.delete("/api/v1/especialidades/999", headers=headers)

    assert respuesta.status_code == 404


def test_eliminar_especialidad_existente(client, autenticar_como):
    _, headers = autenticar_como("Administrador")
    creada = client.post("/api/v1/especialidades/", json={"nombre": "Para borrar"}, headers=headers).json()

    respuesta = client.delete(f"/api/v1/especialidades/{creada['idEspecialidad']}", headers=headers)

    assert respuesta.status_code == 200
    assert respuesta.json() == {"mensaje": "Especialidad eliminada"}
    assert client.get(f"/api/v1/especialidades/{creada['idEspecialidad']}", headers=headers).status_code == 404
