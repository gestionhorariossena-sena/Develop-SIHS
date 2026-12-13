import { useEffect, useId, useRef, type RefObject } from 'react'
import { Link } from 'react-router-dom'

export interface TareaPanel {
  id: string
  titulo: string
  descripcion?: string
  ruta: string
  categoria: string
  icono: string
  prioridad?: 'alta' | 'normal'
}

interface PanelTareasProps {
  id: string
  abierto: boolean
  alCerrar: () => void
  botonAperturaRef: RefObject<HTMLButtonElement | null>
  alReintentar?: () => void
  tareas: TareaPanel[]
  cargando: boolean
  error: string | null
}

export function PanelTareas({
  id, abierto, alCerrar, botonAperturaRef, alReintentar, tareas, cargando, error,
}: PanelTareasProps) {
  const dialogoRef = useRef<HTMLDialogElement>(null)
  const botonCerrarRef = useRef<HTMLButtonElement>(null)
  const tituloId = useId()

  useEffect(() => {
    const dialogo = dialogoRef.current
    if (!dialogo || !abierto) return
    const botonApertura = botonAperturaRef.current

    dialogo.showModal()
    botonCerrarRef.current?.focus()
    const overflowAnterior = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    return () => {
      dialogo.close()
      document.body.style.overflow = overflowAnterior
      botonApertura?.focus()
    }
  }, [abierto, botonAperturaRef])

  return (
    <dialog
      id={id}
      ref={dialogoRef}
      aria-labelledby={tituloId}
      aria-modal="true"
      onCancel={(evento) => {
        evento.preventDefault()
        alCerrar()
      }}
      onClick={(evento) => {
        if (evento.target === evento.currentTarget) alCerrar()
      }}
      className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-full max-w-none overflow-hidden border-0 bg-surface-container-lowest p-0 text-on-surface shadow-xl backdrop:bg-slate-950/45 sm:w-[26rem] sm:border-l sm:border-outline-variant"
    >
      <div className="flex h-full min-h-0 flex-col">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-outline-variant px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 sm:px-5">
          <h2 id={tituloId} className="text-xl font-semibold">Tareas</h2>
          <button
            ref={botonCerrarRef}
            type="button"
            aria-label="Cerrar panel de tareas"
            onClick={alCerrar}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-md text-on-surface-variant hover:bg-surface-container-low focus-visible:outline-2 focus-visible:outline-primary"
          >
            <span className="material-symbols-outlined" aria-hidden="true">close</span>
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-5">
          {cargando && <p role="status" className="text-sm text-on-surface-variant">Cargando tareas…</p>}
          {error && (
            <div className="mb-3 rounded-lg bg-error-container px-3 py-2 text-sm text-on-error-container">
              <p role="alert">{error}</p>
              {alReintentar && (
                <button
                  type="button"
                  onClick={() => {
                    botonCerrarRef.current?.focus()
                    alReintentar()
                  }}
                  className="mt-1 min-h-10 rounded font-semibold underline focus-visible:outline-2 focus-visible:outline-offset-2"
                >
                  Reintentar
                </button>
              )}
            </div>
          )}
          {!cargando && !error && tareas.length === 0 && (
            <p role="status" className="text-sm text-on-surface-variant">No hay tareas pendientes.</p>
          )}
          {tareas.length > 0 && (
            <ul className="divide-y divide-outline-variant border-y border-outline-variant">
              {tareas.map((tarea) => (
                <li key={tarea.id}>
                  <Link
                    to={tarea.ruta}
                    onClick={alCerrar}
                    className="flex items-start gap-3 rounded-sm px-2 py-4 hover:bg-surface-container-low focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
                  >
                    <span className="grid h-8 w-8 shrink-0 place-items-center text-primary">
                      <span className="material-symbols-outlined text-[20px]" aria-hidden="true">{tarea.icono}</span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-sm font-semibold">{tarea.titulo}</span>
                      <span className="mt-1 flex flex-wrap items-center gap-2 text-xs text-on-surface-variant">
                        <span>{tarea.categoria}</span>
                        {tarea.prioridad === 'alta' && (
                          <span className="font-semibold text-error">Prioridad alta</span>
                        )}
                      </span>
                      {tarea.descripcion && (
                        <span className="mt-1 block break-words text-sm text-on-surface-variant">{tarea.descripcion}</span>
                      )}
                    </span>
                    <span className="material-symbols-outlined shrink-0 self-center text-[20px] text-on-surface-variant" aria-hidden="true">chevron_right</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </dialog>
  )
}
