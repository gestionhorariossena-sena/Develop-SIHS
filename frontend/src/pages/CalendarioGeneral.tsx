import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AppShell } from '../components/AppShell'
import { CabeceraGestionHorarios } from '../components/horarios/CabeceraGestionHorarios'
import { DrawerRelacionados } from '../components/relacionados/DrawerRelacionados'
import { formatoHora } from '../components/relacionados/formatoBloque'
import { apiGet, ApiError } from '../services/api'
import { BLOQUES } from './horario/tipos'
import type { Jornada } from './horario/tipos'
import { colorParaBloque } from './horario/gridLogic'
import type { DiaSemana, Ficha, Horario, Trimestre } from '../types/api'

const NOMBRES_DIA_JS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
const NOMBRES_MES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']
const ENCABEZADOS_SEMANA = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']
const MAX_CHIPS_POR_DIA = 3
const CONTROL_MES = 'inline-flex min-h-11 items-center justify-center rounded-md border border-outline bg-surface-container-lowest text-on-surface transition-colors hover:bg-surface-container-low'
const SELECT_FECHA = 'min-h-11 w-full rounded-md border border-outline bg-surface-container-lowest px-2.5 text-base text-on-surface sm:text-sm'

/** Un chip del calendario = un horario (fila de `GET /horarios/`), no una
 * "clase" suelta — un mismo horario puede repetirse varios días de la
 * semana (`horario.dias`) y siempre debe verse del mismo color en todos.
 * El color sale de `colorParaBloque(idHorario)`, la misma función hash que
 * ya usa el editor (`NuevoHorario.tsx`/`CeldaHorario.tsx`) — así un horario
 * se ve igual acá y en el editor, sin mantener una paleta aparte. */
interface ClaseDelDia {
  idHorario: number
  idFicha: number
  programa: string
  jornada: Jornada
  horarios: Horario[]
}

function inicioDeMes(fecha: Date) {
  return new Date(fecha.getFullYear(), fecha.getMonth(), 1)
}

function formatoFechaISO(fecha: Date) {
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`
}

function mismaFecha(a: Date, b: Date) {
  return formatoFechaISO(a) === formatoFechaISO(b)
}

/** Bloque horario institucional al que pertenece el horario (por su hora de
 * inicio) — de ahí se saca la jornada, ya que `Horario` no la trae directo. */
function jornadaDeHorario(horario: Horario): Jornada | null {
  return BLOQUES.find((bloque) => bloque.horaInicio24 === horario.horaInicio)?.jornada ?? null
}

function fechaDentroDeTrimestre(fechaISO: string, trimestre: Trimestre | undefined) {
  if (!trimestre) return false
  return fechaISO >= trimestre.fechaInicio && fechaISO <= trimestre.fechaFin
}

/** Celdas del grid del mes: siempre semanas completas (Lunes a Domingo),
 * incluyendo los días de relleno del mes anterior/siguiente para no dejar
 * huecos — igual que cualquier calendario mensual estándar. */
function construirCeldasMes(mes: Date): { fecha: Date; delMes: boolean }[] {
  const primerDia = new Date(mes.getFullYear(), mes.getMonth(), 1)
  const offsetLunes = (primerDia.getDay() + 6) % 7
  const diasEnMes = new Date(mes.getFullYear(), mes.getMonth() + 1, 0).getDate()
  const totalCeldas = Math.ceil((offsetLunes + diasEnMes) / 7) * 7

  const inicioGrid = new Date(primerDia)
  inicioGrid.setDate(primerDia.getDate() - offsetLunes)

  return Array.from({ length: totalCeldas }, (_, i) => {
    const fecha = new Date(inicioGrid)
    fecha.setDate(inicioGrid.getDate() + i)
    return { fecha, delMes: fecha.getMonth() === mes.getMonth() }
  })
}

const HOY = new Date()

/**
 * "Calendario general" (backlog del navbar, grupo Programación) — vista
 * panorámica de TODAS las clases de la institución mes a mes, derivada de
 * `GET /horarios/` (igual que Vista por instructores/fichas/ambientes): un
 * horario es una plantilla semanal recurrente, así que una clase aparece en
 * un día del calendario si ese día cae dentro de las fechas del trimestre
 * del horario Y su día de la semana coincide con `horario.dias`. Clic en un
 * día abre el detalle completo; el botón "Ver historial de horarios" lleva
 * a HistorialHorarios.tsx (versiones guardadas), que es otro módulo.
 */
export function CalendarioGeneral() {
  const [todosLosHorarios, setTodosLosHorarios] = useState<Horario[]>([])
  const [diasSemana, setDiasSemana] = useState<DiaSemana[]>([])
  const [fichas, setFichas] = useState<Ficha[]>([])
  const [trimestres, setTrimestres] = useState<Trimestre[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [mesActual, setMesActual] = useState(() => inicioDeMes(HOY))
  const [fechaSeleccionada, setFechaSeleccionada] = useState<Date | null>(null)
  const [selAno, setSelAno] = useState(HOY.getFullYear())
  const [selMes, setSelMes] = useState(HOY.getMonth())
  const [selDia, setSelDia] = useState(HOY.getDate())

  useEffect(() => {
    apiGet<Horario[]>('/horarios/')
      .then(setTodosLosHorarios)
      .catch((err: unknown) => setError(err instanceof ApiError ? err.message : 'No se pudo cargar el calendario.'))
      .finally(() => setCargando(false))

    apiGet<DiaSemana[]>('/dias-semana/').then(setDiasSemana).catch(() => {})
    apiGet<Ficha[]>('/fichas/').then(setFichas).catch(() => {})
    apiGet<Trimestre[]>('/trimestres/').then(setTrimestres).catch(() => {})
  }, [])

  const idDiaPorNombreJs = new Map(diasSemana.map((dia) => [dia.nombreDia, dia.idDia]))
  const programaPorFicha = new Map(fichas.map((ficha) => [ficha.idFicha, ficha.programa.nombrePrograma]))
  const trimestrePorId = new Map(trimestres.map((trimestre) => [trimestre.idTrimestre, trimestre]))

  function clasesDeFecha(fecha: Date): ClaseDelDia[] {
    const idDia = idDiaPorNombreJs.get(NOMBRES_DIA_JS[fecha.getDay()])
    if (idDia == null) return []

    const fechaISO = formatoFechaISO(fecha)
    const grupos = new Map<number, ClaseDelDia>()
    for (const horario of todosLosHorarios) {
      if (!horario.dias.includes(idDia)) continue
      if (!fechaDentroDeTrimestre(fechaISO, trimestrePorId.get(horario.idTrimestre))) continue
      const jornada = jornadaDeHorario(horario)
      if (!jornada) continue

      const entrada = grupos.get(horario.idHorario) ?? {
        idHorario: horario.idHorario,
        idFicha: horario.idFicha,
        programa: programaPorFicha.get(horario.idFicha) ?? horario.fichaCodigo ?? `Ficha ${horario.idFicha}`,
        jornada,
        horarios: [],
      }
      entrada.horarios.push(horario)
      grupos.set(horario.idHorario, entrada)
    }
    return [...grupos.values()]
  }

  function navegarA(ano: number, mes: number, dia: number) {
    const diasDelMes = new Date(ano, mes + 1, 0).getDate()
    const fecha = new Date(ano, mes, Math.min(dia, diasDelMes))
    setMesActual(inicioDeMes(fecha))
    setFechaSeleccionada(fecha)
  }

  function alCambiarAno(nuevoAno: number) {
    setSelAno(nuevoAno)
    navegarA(nuevoAno, selMes, selDia)
  }

  function alCambiarMes(nuevoMes: number) {
    setSelMes(nuevoMes)
    navegarA(selAno, nuevoMes, selDia)
  }

  function alCambiarDia(nuevoDia: number) {
    setSelDia(nuevoDia)
    navegarA(selAno, selMes, nuevoDia)
  }

  function irAHoy() {
    setSelAno(HOY.getFullYear())
    setSelMes(HOY.getMonth())
    setSelDia(HOY.getDate())
    navegarA(HOY.getFullYear(), HOY.getMonth(), HOY.getDate())
  }

  function mesAnterior() {
    const nuevo = new Date(mesActual.getFullYear(), mesActual.getMonth() - 1, 1)
    setMesActual(nuevo)
    setSelAno(nuevo.getFullYear())
    setSelMes(nuevo.getMonth())
  }

  function mesSiguiente() {
    const nuevo = new Date(mesActual.getFullYear(), mesActual.getMonth() + 1, 1)
    setMesActual(nuevo)
    setSelAno(nuevo.getFullYear())
    setSelMes(nuevo.getMonth())
  }

  const diasEnMesSeleccionado = new Date(selAno, selMes + 1, 0).getDate()
  const añosTrimestres = trimestres.flatMap((t) => [Number(t.fechaInicio.slice(0, 4)), Number(t.fechaFin.slice(0, 4))])
  const añosDisponibles = [...new Set([HOY.getFullYear() - 1, HOY.getFullYear(), HOY.getFullYear() + 1, ...añosTrimestres])].sort((a, b) => a - b)

  const celdas = construirCeldasMes(mesActual)
  const clasesSeleccionadas = fechaSeleccionada ? clasesDeFecha(fechaSeleccionada) : []

  return (
    <AppShell activo="Gestionar horarios">
      <CabeceraGestionHorarios vista="calendario" descripcion="Consulta las clases programadas por mes" />

      {error && <p role="alert" className="mb-4 rounded-md bg-error-container px-4 py-3 text-sm text-on-error-container">{error}</p>}

      <section className="min-w-0" aria-labelledby="mes-calendario">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-x-5 gap-y-3">
          <h2 id="mes-calendario" aria-live="polite" className="font-display text-2xl font-semibold tracking-tight text-on-surface sm:text-3xl">
            {NOMBRES_MES[mesActual.getMonth()]} {mesActual.getFullYear()}
          </h2>
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={mesAnterior} aria-label="Mes anterior" className={`${CONTROL_MES} w-11`}>
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">chevron_left</span>
            </button>
            <button type="button" onClick={irAHoy} className={`${CONTROL_MES} px-3 text-sm font-semibold`}>Hoy</button>
            <button type="button" onClick={mesSiguiente} aria-label="Mes siguiente" className={`${CONTROL_MES} w-11`}>
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">chevron_right</span>
            </button>
          </div>
        </div>

        <div className="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
          <div role="group" aria-label="Ir a una fecha" className="grid w-full grid-cols-[minmax(3.5rem,1fr)_minmax(0,2fr)_minmax(4.5rem,1fr)] items-end gap-2 sm:w-auto sm:grid-cols-[4.5rem_9.5rem_6rem]">
            <div>
              <label htmlFor="ir-fecha-dia" className="mb-1.5 block text-xs font-semibold text-on-surface-variant">Día</label>
              <select
                id="ir-fecha-dia"
                value={selDia}
                onChange={(evento) => alCambiarDia(Number(evento.target.value))}
                className={SELECT_FECHA}
              >
                {Array.from({ length: diasEnMesSeleccionado }, (_, i) => i + 1).map((dia) => (
                  <option key={dia} value={dia}>{dia}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="ir-fecha-mes" className="mb-1.5 block text-xs font-semibold text-on-surface-variant">Mes</label>
              <select
                id="ir-fecha-mes"
                value={selMes}
                onChange={(evento) => alCambiarMes(Number(evento.target.value))}
                className={SELECT_FECHA}
              >
                {NOMBRES_MES.map((nombre, indice) => (
                  <option key={nombre} value={indice}>{nombre}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="ir-fecha-ano" className="mb-1.5 block text-xs font-semibold text-on-surface-variant">Año</label>
              <select
                id="ir-fecha-ano"
                value={selAno}
                onChange={(evento) => alCambiarAno(Number(evento.target.value))}
                className={SELECT_FECHA}
              >
                {añosDisponibles.map((año) => (
                  <option key={año} value={año}>{año}</option>
                ))}
              </select>
            </div>
          </div>
          <Link to="/horarios/historial" className="inline-flex min-h-11 items-center text-sm font-medium text-primary underline-offset-4 hover:underline">
            Ver registro y versiones
          </Link>
        </div>

        {cargando ? (
          <p role="status" className="border-y border-outline-variant py-12 text-center text-sm text-on-surface-variant">Cargando calendario…</p>
        ) : (
          <div className="overflow-hidden rounded-lg border border-outline-variant bg-surface-container-lowest">
            <div className="grid grid-cols-7 border-b border-outline-variant bg-surface-container-low text-xs font-semibold text-on-surface-variant">
              {ENCABEZADOS_SEMANA.map((nombre) => (
                <div key={nombre} className="py-2.5 text-center">{nombre}</div>
              ))}
            </div>
            <div className="grid grid-cols-7">
              {celdas.map(({ fecha, delMes }) => {
                const clases = clasesDeFecha(fecha)
                const visibles = clases.slice(0, MAX_CHIPS_POR_DIA)
                const restantes = clases.length - visibles.length
                const esHoy = mismaFecha(fecha, HOY)
                const fechaISO = formatoFechaISO(fecha)

                return (
                  <button
                    key={fechaISO}
                    type="button"
                    onClick={() => setFechaSeleccionada(fecha)}
                    aria-label={fecha.toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' })}
                    aria-current={esHoy ? 'date' : undefined}
                    aria-haspopup="dialog"
                    aria-describedby={`clases-${fechaISO}`}
                    className={`relative flex min-h-14 min-w-0 flex-col items-center gap-1 border-r border-b border-outline-variant px-0.5 py-1.5 text-left transition-colors nth-[7n]:border-r-0 nth-last-[-n+7]:border-b-0 hover:bg-primary-container/50 focus-visible:z-10 focus-visible:outline-offset-[-2px] sm:min-h-24 sm:items-stretch sm:p-2 ${
                      delMes ? '' : 'bg-surface-container-low'
                    }`}
                  >
                    <span
                      className={`inline-flex size-6 items-center justify-center self-center rounded-full text-xs tabular-nums sm:self-start ${
                        esHoy ? 'bg-primary font-bold text-on-primary' : delMes ? 'font-semibold text-on-surface' : 'text-on-surface-variant'
                      }`}
                    >
                      {fecha.getDate()}
                    </span>
                    <span id={`clases-${fechaISO}`} className="sr-only">
                      {clases.length === 1 ? '1 clase programada' : `${clases.length} clases programadas`}
                    </span>
                    {clases.length > 0 && (
                      <span aria-hidden="true" className="rounded bg-primary-container px-1.5 text-xs font-semibold tabular-nums text-on-primary-container sm:hidden">
                        {clases.length}
                      </span>
                    )}
                    <span aria-hidden="true" className="hidden min-w-0 space-y-0.5 sm:block">
                      {visibles.map((clase) => {
                        const color = colorParaBloque(String(clase.idHorario))
                        return (
                          <span
                            key={clase.idHorario}
                            className={`block truncate rounded-sm border-l-2 px-1 py-0.5 text-xs font-medium ${color.fondo} ${color.borde} ${color.texto}`}
                          >
                            {clase.programa}
                          </span>
                        )
                      })}
                      {restantes > 0 && (
                        <span className="block px-1 text-xs font-medium text-on-surface-variant">+{restantes} más</span>
                      )}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        )}
        {!cargando && <p className="mt-3 text-sm text-on-surface-variant sm:hidden">El número bajo cada fecha indica cuántas clases hay. Toca el día para verlas.</p>}
      </section>

      {fechaSeleccionada && (
        <DrawerRelacionados
          iniciales={String(fechaSeleccionada.getDate())}
          titulo={fechaSeleccionada.toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' })}
          subtitulo={NOMBRES_DIA_JS[fechaSeleccionada.getDay()]}
          onCerrar={() => setFechaSeleccionada(null)}
        >
          {clasesSeleccionadas.length === 0 ? (
            <p className="border-y border-outline-variant py-6 text-sm text-on-surface-variant">Sin clases programadas este día.</p>
          ) : (
            <ul className="divide-y divide-outline-variant border-y border-outline-variant">
              {clasesSeleccionadas.map((clase) => {
                const color = colorParaBloque(String(clase.idHorario))
                return (
                  <li key={clase.idHorario} className="py-4">
                    <div className={`mb-2 border-l-2 pl-3 ${color.borde}`}>
                      <p className="text-xs font-medium text-on-surface-variant">Horario #{clase.idHorario}</p>
                      <h3 className="text-sm font-semibold text-on-surface">{clase.programa}</h3>
                    </div>
                    <p className="text-sm text-on-surface-variant">
                      Jornada {clase.jornada} · {clase.horarios.map((h) => `${formatoHora(h.horaInicio)}-${formatoHora(h.horaFin)}`).join(', ')}
                    </p>
                    <p className="text-sm text-on-surface-variant">
                      {[...new Set(clase.horarios.map((h) => h.instructorNombre).filter(Boolean))].join(', ') || 'Sin instructor'}
                    </p>
                    <p className="text-sm text-on-surface-variant">
                      {[...new Set(clase.horarios.map((h) => h.ambienteNombre).filter(Boolean))].join(', ') || 'Sin ambiente'}
                    </p>
                    <Link
                      to={`/horarios/completos?id=${clase.idHorario}`}
                      className="mt-1 inline-flex min-h-11 items-center text-sm font-medium text-primary underline-offset-4 hover:underline"
                    >
                      Ver horario completo →
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </DrawerRelacionados>
      )}
    </AppShell>
  )
}
