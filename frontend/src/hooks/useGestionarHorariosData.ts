import { useEffect, useState } from 'react'
import { apiGet, ApiError } from '../services/api'
import type { Ambiente, AuditoriaCrucesResponse, DiaSemana, Ficha, Horario, Sede, Trimestre, Usuario } from '../types/api'

interface GestionarHorariosData { horarios: Horario[]; fichas: Ficha[]; instructores: Usuario[]; ambientes: Ambiente[]; sedes: Sede[]; trimestres: Trimestre[]; diasSemana: DiaSemana[]; auditoria: AuditoriaCrucesResponse | null; cargandoAuditoria: boolean; errorAuditoria: string | null; cargando: boolean; error: string | null; erroresCatalogos: string[]; actualizarHorario: (horario: Horario) => void; marcarLotePublicado: (idTrimestre: number, idInstructor?: string) => void; recargarAuditoria: () => void }
const VACIO: GestionarHorariosData = { horarios: [], fichas: [], instructores: [], ambientes: [], sedes: [], trimestres: [], diasSemana: [], auditoria: null, cargandoAuditoria: true, errorAuditoria: null, cargando: true, error: null, erroresCatalogos: [], actualizarHorario: () => {}, marcarLotePublicado: () => {}, recargarAuditoria: () => {} }

/** Carga en paralelo los recursos independientes de la vista global. */
export function useGestionarHorariosData(): GestionarHorariosData {
  const [datos, setDatos] = useState<GestionarHorariosData>(VACIO)

  // Trae la auditoría real y la aplica al estado -- lo usa tanto el efecto
  // de montaje como `recargarAuditoria`. No toca `cargandoAuditoria` antes
  // de pedirla: quien llama decide si corresponde mostrar "cargando" (ver
  // `recargarAuditoria` más abajo); llamarlo acá sería un setState síncrono
  // dentro del cuerpo del efecto de montaje.
  function obtenerAuditoria(activo: () => boolean) {
    apiGet<AuditoriaCrucesResponse>('/horarios/auditoria-cruces')
      .then((auditoria) => {
        // Si la carga inicial (o un recargarAuditoria anterior) falló,
        // errorAuditoria queda viejo en el estado -- sin limpiarlo acá, un
        // reintento exitoso seguía mostrando el error previo en vez de la
        // auditoría fresca (DrawerHorario revisa errorConflictos primero).
        if (activo()) setDatos((anterior) => ({ ...anterior, auditoria, cargandoAuditoria: false, errorAuditoria: null }))
      })
      .catch((causa: unknown) => {
        if (activo()) setDatos((anterior) => ({ ...anterior, cargandoAuditoria: false, errorAuditoria: causa instanceof ApiError ? causa.message : 'No se pudo consultar la auditoría de conflictos.' }))
      })
  }

  useEffect(() => {
    let activo = true
    const recursos = [['horarios', apiGet<Horario[]>('/horarios/')], ['fichas', apiGet<Ficha[]>('/fichas/')], ['instructores', apiGet<Usuario[]>('/usuarios/')], ['ambientes', apiGet<Ambiente[]>('/ambientes')], ['sedes', apiGet<Sede[]>('/sedes')], ['períodos académicos', apiGet<Trimestre[]>('/trimestres/')], ['días de semana', apiGet<DiaSemana[]>('/dias-semana/')]] as const
    const solicitudes = recursos.map(([, solicitud]) => solicitud)
    Promise.allSettled(solicitudes).then((resultados) => {
      if (!activo) return
      const [horarios, fichas, instructores, ambientes, sedes, trimestres, diasSemana] = resultados.map((resultado) => resultado.status === 'fulfilled' ? resultado.value : []) as [Horario[], Ficha[], Usuario[], Ambiente[], Sede[], Trimestre[], DiaSemana[]]
      const fallo = resultados[0]
      const erroresCatalogos = resultados.slice(1).flatMap((resultado, indice) => resultado.status === 'rejected' ? [recursos[indice + 1][0]] : [])
      setDatos((anterior) => ({ ...anterior, horarios, fichas, instructores, ambientes, sedes, trimestres, diasSemana, cargando: false, error: fallo.status === 'rejected' ? (fallo.reason instanceof ApiError ? fallo.reason.message : 'No se pudo cargar el listado de horarios.') : null, erroresCatalogos }))
    })
    // La auditoría se carga una sola vez al montar para que las cuatro
    // perspectivas y el drawer hablen de la misma respuesta real. Es
    // independiente de los catálogos: si tarda o falla, la gestión de
    // bloques sigue disponible.
    obtenerAuditoria(() => activo)
    return () => { activo = false }
  }, [])
  return {
    ...datos,
    actualizarHorario: (actualizado) => setDatos((anterior) => ({
      ...anterior, horarios: anterior.horarios.map((horario) => horario.idHorario === actualizado.idHorario ? actualizado : horario),
    })),
    // El conflicto que el cajón resuelve (publicar/despublicar/editar un
    // bloque) debe reflejarse sin recargar la pantalla -- a diferencia del
    // efecto de montaje, acá sí mostramos "cargando" porque es una acción
    // explícita de la persona, no la carga inicial silenciosa.
    recargarAuditoria: () => {
      setDatos((anterior) => ({ ...anterior, cargandoAuditoria: true }))
      obtenerAuditoria(() => true)
    },
    marcarLotePublicado: (idTrimestre, idInstructor) => setDatos((anterior) => ({
      ...anterior,
      horarios: anterior.horarios.map((horario) =>
        horario.idTrimestre === idTrimestre && (!idInstructor || horario.idInstructor === idInstructor)
          && horario.activo && !horario.publicado ? { ...horario, publicado: true } : horario),
    })),
  }
}
