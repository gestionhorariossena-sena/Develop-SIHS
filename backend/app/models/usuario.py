from sqlalchemy import Boolean, Column, DateTime, Enum, ForeignKey, Integer, String, false
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from app.core.database import Base
from app.models.especialidad import usuario_especialidad


class Usuario(Base):
    """Perfil del dominio SIHS. La autenticación (password, sesiones,
    recuperación de contraseña) vive en auth.users, administrada por
    Supabase Auth — "idUsuario" es el mismo UUID que ese usuario allá."""

    __tablename__ = "usuarios"

    idUsuario = Column(UUID(as_uuid=True), primary_key=True)

    nombre = Column(String(100), nullable=False)
    email = Column(String(100), unique=True, nullable=False)
    numeroDocumento = Column(String(30), unique=True, nullable=True)
    # Solo se llena para perfiles creados por una carga masiva de instructores.
    # Así el lote puede deshacerse sin tocar cuentas creadas manualmente.
    idLoteImportacionInstructor = Column(
        UUID(as_uuid=True),
        # use_alter+name: usuarios<->lotes_importacion_instructores es un
        # ciclo de FK real (el lote referencia al admin que lo creó, un
        # usuario referencia al lote que lo creó). Sin esto, DROP TABLE no
        # puede ordenar las tablas y Base.metadata.drop_all() revienta con
        # CircularDependencyError (ver tests/test_real_postgres.py).
        ForeignKey(
            "lotes_importacion_instructores.idLote",
            ondelete="SET NULL",
            use_alter=True,
            name="fk_usuarios_lote_importacion_instructor",
        ),
        nullable=True,
        index=True,
    )
    # Si Auth ya tenía el correo, el lote creó solo el perfil local: nunca se
    # debe borrar esa identidad externa al revertir el lote.
    creadoAuthPorLote = Column(Boolean, server_default=false(), nullable=False)
    # SCRUM-103: cuando el panel de aprobación crea la cuenta con una
    # contraseña temporal generada por el sistema (en vez de la que eligió
    # la propia persona), esto queda en True y el frontend debe bloquear la
    # navegación hasta que establezca su propia contraseña.
    debeCambiarClave = Column(Boolean, server_default=false(), nullable=False)

    estado = Column(
        Enum("activo", "inactivo", name="estado_usuario"),
        default="activo",
    )

    fechaRegistro = Column(DateTime(timezone=True), server_default=func.now())

    # Solo aplica a instructores — nullable a propósito, ver
    # _Docs/Documentación general/PLAN_INTEGRACION_LOGICA_Y_BD.md §2.2.
    tipoContrato = Column(String(20))
    horasContratadasSemana = Column(Integer)
    codigoInstructor = Column(String(20), unique=True, nullable=True)
    # Campo histórico: trimestre asociado al código antiguo de instructor.
    # El alta actual no emite códigos ni depende de este campo.
    idTrimestre = Column(Integer, ForeignKey("trimestres.idTrimestre"), nullable=True)
    # Sigla/iniciales cortas (ej. "DC", "LM") — así referencian instructores
    # ambas coordinaciones en sus horarios reales, distinto de
    # codigoInstructor (el código de registro que ya existía).
    sigla = Column(String(10), nullable=True)
    # Tema de la interfaz elegido por la persona ("claro", "oscuro" o
    # "sistema"). NULL = nunca eligió; el cliente usa su valor local.
    preferenciaTema = Column(String(10), nullable=True)

    roles = relationship(
        "Rol",
        secondary="usuario_rol",
        back_populates="usuarios",
    )

    especialidades = relationship(
        "Especialidad",
        secondary=usuario_especialidad,
        back_populates="usuarios",
    )
