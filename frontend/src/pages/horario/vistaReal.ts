import { DIAS } from './tipos'
import type { BloqueClase, BloqueHorario, GridAsignaciones, Jornada } from './tipos'
import type { Horario } from '../../types/api'

const ORDEN_JORNADA: Jornada[] = ['Mañana', 'Tarde', 'Noche']

export interface VistaSemanal {
  bloques: BloqueClase[]
  grid: GridAsignaciones
  franjas: BloqueHorario[]
  /** Registros sin día válido o con horas inconsistentes. */
  sinUbicar: Horario[]
  /** Jornadas presentes en la grilla, en orden Mañana/Tarde/Noche -- para
   * el encabezado ("Jornada Diurna", "Mañana y Tarde", etc.). */
  jornadas: Jornada[]
}

/**
 * Convierte una lista de horarios reales (GET /horarios/, GET
 * /ficha-usuario/mi-horario) en el shape que espera `GridHorario`
 * (bloques + grid) -- generaliza `construirVistaClaseReal` de
 * HistorialHorarios.tsx para más de un horario a la vez. Reusable por
 * cualquier pantalla que necesite pintar horarios reales en la grilla
 * institucional (esta pantalla, y a futuro "Mi Horario" de instructor).
 */
export function construirVistaSemanal(horarios: Horario[]): VistaSemanal {
  const grid: GridAsignaciones = []
  const bloques: BloqueClase[] = []
  const franjas: BloqueHorario[] = []
  const sinUbicar: Horario[] = []
  const jornadasPresentes = new Set<Jornada>()
  const jornadaDe = (h: Horario): Jornada => {
    const hora = Number(h.horaInicio.slice(0, 2))
    return hora < 12 ? 'Mañana' : hora < 18 ? 'Tarde' : 'Noche'
  }

  // La consulta puede traer rangos distintos de los seis del editor (por
  // ejemplo 08:00–10:00). Cada rango real necesita su propia fila visible.
  const ordenados = [...horarios].sort((a, b) =>
    ORDEN_JORNADA.indexOf(jornadaDe(a)) - ORDEN_JORNADA.indexOf(jornadaDe(b))
    || a.horaInicio.localeCompare(b.horaInicio)
    || a.horaFin.localeCompare(b.horaFin),
  )
  const indicePorFranja = new Map<string, number>()

  for (const horario of ordenados) {
    const diasValidos = horario.dias.filter((dia) => dia >= 1 && dia <= DIAS.length)
    if (horario.horaFin <= horario.horaInicio || diasValidos.length === 0) {
      sinUbicar.push(horario)
      continue
    }

    const jornada = jornadaDe(horario)
    const clave = `${jornada}|${horario.horaInicio}|${horario.horaFin}`
    let bloqueIdx = indicePorFranja.get(clave)
    if (bloqueIdx === undefined) {
      bloqueIdx = franjas.length
      indicePorFranja.set(clave, bloqueIdx)
      franjas.push({
        jornada,
        horaInicio: horario.horaInicio.slice(0, 5),
        horaFin: horario.horaFin.slice(0, 5),
        horaInicio24: horario.horaInicio,
        horaFin24: horario.horaFin,
      })
      grid.push(DIAS.map(() => null))
    }

    const id = `horario-${horario.idHorario}`
    const tematica = [horario.resultadoCodigo, horario.resultadoDescripcion].filter(Boolean).join(' — ') || 'Clase'
    bloques.push({
      id,
      tematica,
      instructor: horario.instructorNombre ?? '—',
      ficha: horario.fichaCodigo ?? '—',
      ambiente: horario.ambienteNombre ?? '—',
    })

    jornadasPresentes.add(jornada)

    for (const dia of diasValidos) {
      const diaIdx = dia - 1
      grid[bloqueIdx][diaIdx] = id
    }
  }

  return {
    bloques,
    grid,
    franjas,
    sinUbicar,
    jornadas: ORDEN_JORNADA.filter((j) => jornadasPresentes.has(j)),
  }
}

/** Duración en horas de un rango "HH:MM:SS"-"HH:MM:SS". */
export function duracionHoras(horaInicio: string, horaFin: string): number {
  const [horaIni, minIni] = horaInicio.split(':').map(Number)
  const [horaFinN, minFin] = horaFin.split(':').map(Number)
  return horaFinN + minFin / 60 - (horaIni + minIni / 60)
}

export interface ProximaClase {
  horario: Horario
  fecha: Date
}

/**
 * Próxima ocurrencia entre todos los horarios: para cada (horario, día)
 * calcula la próxima fecha/hora futura (si hoy ya pasó esa hora, salta a
 * la semana siguiente) y devuelve la más cercana a `ahora`. `idDia` del
 * backend es 1=Lunes...6=Sábado, igual que `Date.getDay()` (0=Domingo,
 * 1=Lunes...6=Sábado) para ese mismo rango -- no hace falta offset.
 */
export function proximaClase(horarios: Horario[], ahora: Date): ProximaClase | null {
  let mejor: ProximaClase | null = null

  for (const horario of horarios) {
    const [horas, minutos] = horario.horaInicio.split(':').map(Number)

    for (const dia of horario.dias) {
      if (dia < 1 || dia > 6) continue

      const diasHasta = (dia - ahora.getDay() + 7) % 7
      const candidata = new Date(ahora)
      candidata.setDate(ahora.getDate() + diasHasta)
      candidata.setHours(horas, minutos, 0, 0)

      if (candidata.getTime() <= ahora.getTime()) {
        candidata.setDate(candidata.getDate() + 7)
      }

      if (!mejor || candidata.getTime() < mejor.fecha.getTime()) {
        mejor = { horario, fecha: candidata }
      }
    }
  }

  return mejor
}

/** "14h 22m" a partir de la diferencia entre dos fechas (nunca negativo). */
export function formatearCuentaRegresiva(desde: Date, hasta: Date): string {
  const totalMinutos = Math.max(0, Math.round((hasta.getTime() - desde.getTime()) / 60000))
  const horas = Math.floor(totalMinutos / 60)
  const minutos = totalMinutos % 60
  if (horas === 0) return `${minutos}m`
  return `${horas}h ${minutos}m`
}
