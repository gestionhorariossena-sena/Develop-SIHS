import { useState } from 'react'
import { apiPatch } from '../services/api'
import type { Notificacion } from '../types/api'

type TipoNotificacion = Notificacion['tipo']
type GrupoNotificacion = 'Hoy' | 'Ayer' | 'Esta semana'

const GRUPOS: GrupoNotificacion[] = ['Hoy', 'Ayer', 'Esta semana']

const ICONO_TIPO: Record<TipoNotificacion, string> = {
  cruce: 'warning',
  horario: 'calendar_today',
  ambiente: 'location_on',
  sistema: 'notifications',
}

interface NotificacionesPanelProps {
  notificaciones: Notificacion[]
  onNotificacionesActualizadas: (
    notificaciones: Notificacion[],
  ) => void
  onCerrar: () => void
}

function obtenerGrupo(fechaCreacion: string): GrupoNotificacion {
  const fecha = new Date(fechaCreacion)
  const ahora = new Date()

  const inicioHoy = new Date(
    ahora.getFullYear(),
    ahora.getMonth(),
    ahora.getDate(),
  )

  const inicioAyer = new Date(inicioHoy)
  inicioAyer.setDate(inicioAyer.getDate() - 1)

  const inicioSemana = new Date(inicioHoy)
  const diaSemana = inicioSemana.getDay()
  const diasDesdeLunes = diaSemana === 0 ? 6 : diaSemana - 1
  inicioSemana.setDate(inicioSemana.getDate() - diasDesdeLunes)

  if (fecha >= inicioHoy) {
    return 'Hoy'
  }

  if (fecha >= inicioAyer) {
    return 'Ayer'
  }

  if (fecha >= inicioSemana) {
    return 'Esta semana'
  }

  return 'Esta semana'
}

function formatearHora(fechaCreacion: string) {
  const fecha = new Date(fechaCreacion)

  return fecha.toLocaleTimeString('es-CO', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  })
}

export function NotificacionesPanel({
  notificaciones,
  onNotificacionesActualizadas,
  onCerrar,
}: NotificacionesPanelProps) {
  const [marcandoTodas, setMarcandoTodas] = useState(false)
  const [marcandoId, setMarcandoId] = useState<number | null>(null)

  const cantidadNoLeidas = notificaciones.filter(
    (notificacion) => !notificacion.leida,
  ).length

  async function marcarTodasLeidas() {
    if (cantidadNoLeidas === 0 || marcandoTodas) return

    setMarcandoTodas(true)

    try {
      await apiPatch('/notificaciones/marcar-todas-leidas')

      onNotificacionesActualizadas(
        notificaciones.map((notificacion) => ({
          ...notificacion,
          leida: true,
        })),
      )
    } catch {
      // El estado no cambia si el backend no confirma la operación.
    } finally {
      setMarcandoTodas(false)
    }
  }

  async function marcarComoLeida(idNotificacion: number) {
    if (marcandoId !== null) return

    const notificacion = notificaciones.find(
      (item) => item.idNotificacion === idNotificacion,
    )

    if (!notificacion || notificacion.leida) return

    setMarcandoId(idNotificacion)

    try {
      const actualizada = await apiPatch<Notificacion>(
        `/notificaciones/${idNotificacion}/leida`,
      )

      onNotificacionesActualizadas(
        notificaciones.map((item) =>
          item.idNotificacion === idNotificacion
            ? actualizada
            : item,
        ),
      )
    } catch {
      // El estado no cambia si el backend no confirma la operación.
    } finally {
      setMarcandoId(null)
    }
  }

  return (
    <div role="region" aria-label="Panel de notificaciones" className="fixed inset-x-2 top-16 z-50 mt-2 rounded-lg border border-outline-variant bg-surface-container-lowest shadow-md [--timix-header-focus:var(--color-primary)] sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:w-80">
      <div className="flex items-center justify-between gap-3 border-b border-outline-variant px-4 py-3">
        <div>
          <p className="text-sm font-semibold text-on-surface">
            Notificaciones
          </p>

          <p className="text-xs text-on-surface-variant">
            {cantidadNoLeidas > 0
              ? `${cantidadNoLeidas} sin leer`
              : 'Al día'}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => void marcarTodasLeidas()}
            disabled={cantidadNoLeidas === 0 || marcandoTodas}
            title={
              cantidadNoLeidas === 0
                ? 'No hay notificaciones sin leer'
                : 'Marcar todas como leídas'
            }
            className={`min-h-9 rounded-sm text-xs font-medium ${
              cantidadNoLeidas === 0 || marcandoTodas
                ? 'cursor-not-allowed text-on-surface-variant'
                : 'text-primary hover:underline'
            }`}
          >
            {marcandoTodas ? 'Marcando…' : 'Marcar leídas'}
          </button>

          <button
            type="button"
            onClick={onCerrar}
            title="Cerrar"
            aria-label="Cerrar notificaciones"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-on-surface-variant hover:bg-surface-container-low"
          >
            <span className="material-symbols-outlined text-lg" aria-hidden="true">close</span>
          </button>
        </div>
      </div>

      <div className="max-h-80 overflow-y-auto">
        {notificaciones.length === 0 && (
          <p className="px-4 py-6 text-center text-sm text-on-surface-variant">
            No tienes notificaciones.
          </p>
        )}

        {GRUPOS.map((grupo) => {
          const items = notificaciones.filter(
            (notificacion) =>
              obtenerGrupo(notificacion.fechaCreacion) === grupo,
          )

          if (items.length === 0) return null

          return (
            <div key={grupo}>
              <p className="px-4 pb-1 pt-3 text-xs font-semibold text-on-surface-variant">
                {grupo}
              </p>

              {items.map((notificacion) => (
                <button
                  key={notificacion.idNotificacion}
                  type="button"
                  onClick={() =>
                    void marcarComoLeida(
                      notificacion.idNotificacion,
                    )
                  }
                  disabled={
                    notificacion.leida ||
                    marcandoId === notificacion.idNotificacion
                  }
                  className="flex w-full items-start gap-2 px-4 py-3 text-left enabled:hover:bg-surface-container-low focus-visible:-outline-offset-2 disabled:cursor-default"
                >
                  <span className="mt-2 w-2 shrink-0">
                    {!notificacion.leida && (
                      <span className="block h-2 w-2 rounded-full bg-primary" />
                    )}
                  </span>

                  <span className="material-symbols-outlined shrink-0 text-lg text-on-surface-variant" aria-hidden="true">
                    {ICONO_TIPO[notificacion.tipo]}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p
                        className={`text-sm ${
                          notificacion.leida
                            ? 'font-medium text-on-surface-variant'
                            : 'font-semibold text-on-surface'
                        }`}
                      >
                        {notificacion.tipo.charAt(0).toUpperCase() +
                          notificacion.tipo.slice(1)}
                      </p>

                      <span className="shrink-0 text-[11px] text-on-surface-variant">
                        {formatearHora(
                          notificacion.fechaCreacion,
                        )}
                      </span>
                    </div>

                    <p className="mt-0.5 line-clamp-2 text-xs text-on-surface-variant">
                      {notificacion.mensaje}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )
        })}
      </div>
    </div>
  )
}