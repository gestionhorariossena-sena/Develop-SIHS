from datetime import datetime
from enum import Enum
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field


class EstadoSolicitudAcceso(str, Enum):
    PENDIENTE = "pendiente"
    APROBADA = "aprobada"
    RECHAZADA = "rechazada"


class SolicitudAccesoCreate(BaseModel):
    """POST /solicitudes-acceso/ -- público, la persona todavía no tiene
    cuenta en Supabase Auth en este punto (por eso texto libre, no un
    idUsuario).

    `idRolSolicitado` es opcional: Registro.tsx (el único formulario público
    que llama este endpoint hoy) no lo envía -- ese formulario es
    exclusivamente "¿Eres coordinador? Solicita acceso", así que el
    servicio resuelve el rol "Coordinador" por nombre cuando no llega.
    Sigue aceptando un id explícito para no romper otros llamadores."""

    nombre: str = Field(min_length=1, max_length=150)
    email: EmailStr
    numeroDocumento: str = Field(min_length=1, max_length=30)
    idRolSolicitado: int | None = None
    motivo: str = Field(min_length=1)


class SolicitudAccesoResponse(BaseModel):
    idSolicitud: int
    nombre: str
    email: str
    numeroDocumento: str
    idRolSolicitado: int
    # Resuelto en el servicio (join con roles) -- igual criterio que
    # HorarioService.a_response con instructorNombre/ambienteNombre, para
    # no obligar al frontend a pedirlo aparte.
    rolSolicitado: str | None = None
    motivo: str
    estado: EstadoSolicitudAcceso
    motivoRechazo: str | None = None
    fechaSolicitud: datetime
    fechaResolucion: datetime | None = None
    idAdminResolvio: UUID | None = None


class SolicitudAccesoAprobar(BaseModel):
    """El admin puede otorgar un rol distinto al solicitado -- el mockup
    lo permite vía un selector precargado con el rol solicitado."""

    idRol: int


class SolicitudAccesoAprobadaResponse(BaseModel):
    """Respuesta de POST /{id}/aprobar -- espejo de
    SolicitudAccesoAprobada en frontend/src/types/api.ts. `passwordTemporal`
    solo viaja mientras el SMTP del proyecto no esté configurado
    (correoEnviado=False); el Administrador la entrega a mano."""

    solicitud: SolicitudAccesoResponse
    email: str
    passwordTemporal: str | None = None
    correoEnviado: bool


class SolicitudAccesoRechazar(BaseModel):
    motivoRechazo: str = Field(min_length=1)
