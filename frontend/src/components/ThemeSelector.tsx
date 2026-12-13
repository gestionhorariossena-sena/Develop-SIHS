import { useTheme } from '../hooks/useTheme'
import type { Tema } from '../context/theme-context'

const OPCIONES = [
  { valor: 'claro', etiqueta: 'Tema claro', icono: 'light_mode' },
  { valor: 'oscuro', etiqueta: 'Tema oscuro', icono: 'dark_mode' },
  { valor: 'sistema', etiqueta: 'Usar tema del sistema', icono: 'desktop_windows' },
] as const

interface ThemeSelectorProps {
  institucional?: boolean
  /** Se llama después de aplicar el tema. AppShell lo usa para guardarlo
   * en el backend; en login/presentación no hay sesión y se omite. */
  alCambiar?: (tema: Tema) => void
}

export function ThemeSelector({ alCambiar, institucional = false }: ThemeSelectorProps = {}) {
  const { tema, setTema } = useTheme()

  return (
    <div className={`inline-flex items-center gap-1 rounded-md border p-0.5 ${institucional ? 'border-institutional-hover' : 'border-outline-variant bg-surface-container-lowest'}`} role="group" aria-label="Tema de la interfaz">
      {OPCIONES.map((opcion) => {
        const activo = tema === opcion.valor
        return (
          <button
            key={opcion.valor}
            type="button"
            onClick={() => {
              if (opcion.valor === tema) return
              setTema(opcion.valor)
              alCambiar?.(opcion.valor)
            }}
            title={opcion.etiqueta}
            aria-label={opcion.etiqueta}
            aria-pressed={activo}
            className={`flex h-8 w-8 items-center justify-center rounded-sm transition-colors ${
              institucional
                ? 'text-institutional-muted hover:bg-institutional-hover aria-pressed:bg-institutional-hover aria-pressed:text-white'
                : 'text-on-surface-variant hover:bg-surface-container-low aria-pressed:bg-primary-container aria-pressed:text-on-primary-container'
            }`}
          >
            <span className="material-symbols-outlined text-lg" aria-hidden="true">{opcion.icono}</span>
          </button>
        )
      })}
    </div>
  )
}
