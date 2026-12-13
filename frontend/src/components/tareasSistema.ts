import { apiGet } from '../services/api'
import type { AnotacionHorario, SolicitudAcceso, SolicitudCambioHorario, Usuario } from '../types/api'
import type { TareaPanel } from './PanelTareas'

interface PublicacionPorRevisar {
  idPublicacion: number
  estado: string
  revision: number
}

type SolicitudAccesoPendiente = Pick<SolicitudAcceso, 'idSolicitud' | 'nombre' | 'estado'> & {
  rolSolicitado: string | null
}

export interface ResultadoTareas {
  tareas: TareaPanel[]
  error: string | null
}

/** Solo pendientes que la persona puede resolver; una programación en espera
 * o una solicitud propia enviada no implica trabajo adicional. */
export async function cargarTareasSistema(roles: string[]): Promise<ResultadoTareas> {
  const esAdmin = roles.includes('Administrador')
  const puedeGestionar = esAdmin || roles.includes('Coordinador')
  const fuentes: Promise<TareaPanel[]>[] = []

  if (roles.includes('Aprendiz')) {
    fuentes.push(apiGet<AnotacionHorario[]>('/anotaciones-horario/mias').then((anotaciones) =>
      anotaciones.filter((anotacion) => anotacion.recordatorioActivo).map((anotacion) => ({
        id: `recordatorio-${anotacion.idAnotacion}`,
        titulo: anotacion.nota,
        descripcion: anotacion.etiqueta,
        ruta: '/mi-horario-aprendiz',
        categoria: 'Recordatorios',
        icono: 'notification_important',
        prioridad: anotacion.etiqueta === 'Importante' ? 'alta' as const : 'normal' as const,
      })),
    ))
  }

  if (esAdmin) {
    fuentes.push(apiGet<SolicitudAccesoPendiente[]>('/solicitudes-acceso/?estado=pendiente').then((solicitudes) =>
      solicitudes.filter((solicitud) => solicitud.estado === 'pendiente').map((solicitud) => ({
        id: `acceso-${solicitud.idSolicitud}`,
        titulo: `Resolver acceso de ${solicitud.nombre}`,
        descripcion: solicitud.rolSolicitado ? `Rol solicitado: ${solicitud.rolSolicitado}` : undefined,
        ruta: '/panel-administracion',
        categoria: 'Accesos',
        icono: 'person_add',
      })),
    ))
    fuentes.push(apiGet<Usuario[]>('/usuarios/').then((usuarios) =>
      usuarios.filter((usuario) => usuario.estado === 'activo' && usuario.roles.length === 0).map((usuario) => ({
        id: `rol-${usuario.idUsuario}`,
        titulo: `Asignar rol a ${usuario.nombre}`,
        descripcion: 'La cuenta todavía no tiene un rol asignado.',
        ruta: '/aprobar-solicitudes',
        categoria: 'Usuarios',
        icono: 'manage_accounts',
      })),
    ))
  }

  if (puedeGestionar) {
    fuentes.push(apiGet<SolicitudCambioHorario[]>('/solicitudes-cambio-horario/?estado=pendiente').then((solicitudes) =>
      solicitudes.filter((solicitud) => solicitud.estado === 'pendiente').map((solicitud) => ({
        id: `cambio-${solicitud.idSolicitud}`,
        titulo: `Resolver solicitud de ${solicitud.instructorNombre ?? 'instructor'}`,
        descripcion: solicitud.motivo,
        ruta: '/cambios',
        categoria: 'Cambios de horario',
        icono: 'event_repeat',
      })),
    ))
    fuentes.push(apiGet<PublicacionPorRevisar[]>('/publicaciones-programadas/?estado=revision_requerida').then((publicaciones) =>
      publicaciones.filter((publicacion) => publicacion.estado === 'revision_requerida').map((publicacion) => ({
        id: `publicacion-${publicacion.idPublicacion}`,
        titulo: `Revisar publicación #${publicacion.idPublicacion}`,
        descripcion: `Una edición invalidó la aprobación de la revisión ${publicacion.revision}.`,
        ruta: '/horarios/publicaciones-programadas',
        categoria: 'Publicación',
        icono: 'published_with_changes',
        prioridad: 'alta' as const,
      })),
    ))
  }

  const resultados = await Promise.allSettled(fuentes)
  const tareas = resultados.flatMap((resultado) => resultado.status === 'fulfilled' ? resultado.value : [])
  const fallos = resultados.filter((resultado) => resultado.status === 'rejected').length
  let error = null
  if (fallos > 0) {
    error = fallos === resultados.length
      ? 'No se pudieron consultar las tareas.'
      : 'No se pudieron consultar todas las tareas. Se muestran las que están disponibles.'
  }
  return {
    tareas: tareas.sort((a, b) => Number(b.prioridad === 'alta') - Number(a.prioridad === 'alta')),
    error,
  }
}
