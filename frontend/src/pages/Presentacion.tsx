import { lazy, Suspense } from 'react'
import { Link } from 'react-router-dom'
import senaLogo from '../assets/logo-sena.svg'
import { ThemeSelector } from '../components/ThemeSelector'

const LogoTimix3D = lazy(() => import('../components/LogoTimix3D'))

const FUNCIONALIDADES = [
  {
    titulo: 'Crear horarios',
    descripcion: 'Organiza los bloques de una ficha y valida la disponibilidad de instructores y ambientes antes de publicar.',
  },
  {
    titulo: 'Revisar conflictos',
    descripcion: 'Consulta los cruces de ficha, instructor o ambiente en los horarios guardados.',
  },
  {
    titulo: 'Consultar la programación',
    descripcion: 'Cambia entre la lista de bloques, el calendario general y las vistas por ficha, instructor o ambiente.',
  },
  {
    titulo: 'Ver mi horario',
    descripcion: 'Consulta tus clases publicadas. Si eres instructor, puedes descargar tu horario y solicitar cambios.',
  },
]

export function Presentacion() {
  return (
    <div className="flex min-h-screen flex-col bg-surface-container-lowest text-on-surface">
      <header className="border-t-4 border-t-[#39a900] border-b border-b-outline-variant bg-surface-container-lowest">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-8">
          <div className="flex items-center gap-3">
            <img src={senaLogo} alt="SENA" className="h-10 w-10 object-contain" />
            <div className="leading-tight">
              <p className="font-display text-lg font-semibold">TIMIX</p>
              <p className="text-xs text-on-surface-variant">SENA · CGMLTI</p>
            </div>
          </div>

          <nav aria-label="Acceso" className="flex flex-wrap items-center gap-3">
            <ThemeSelector />
            <Link to="/login" className="hidden rounded-md px-3 py-2 text-sm font-medium text-on-surface-variant transition-colors hover:bg-surface-container-low hover:text-on-surface sm:inline-flex">
              Iniciar sesión
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1">
        <section aria-labelledby="presentacion-title" className="bg-[#00324d] text-white">
          <div className="mx-auto grid max-w-6xl items-center gap-6 px-4 py-8 sm:px-8 sm:py-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-12 lg:py-16">
            <div>
              <h1 id="presentacion-title" className="max-w-xl text-balance font-display text-3xl font-semibold leading-tight tracking-tight text-white sm:text-5xl">
                Horarios de formación del CGMLTI
              </h1>
              <p className="mt-4 max-w-lg text-base leading-relaxed text-[#dceaf2]">
                Consulta las clases publicadas o gestiona la programación de fichas, instructores y ambientes del SENA en la sede Calle 52.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link to="/login" className="inline-flex min-h-11 items-center gap-2 rounded-md bg-[#39a900] px-4 text-sm font-semibold text-[#102b00] transition-colors hover:bg-[#52bb20] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
                  Iniciar sesión
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">arrow_forward</span>
                </Link>
                <Link to="/registro" className="inline-flex min-h-11 items-center rounded-md border border-white/50 px-4 text-sm font-semibold transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
                  Registrarse
                </Link>
              </div>
            </div>

            <div className="h-52 min-w-0 sm:h-72 lg:h-80">
              <Suspense fallback={<div className="flex h-full items-center justify-center font-display text-5xl font-semibold text-[#73cf46]">TIMIX</div>}>
                <LogoTimix3D className="h-full w-full" />
              </Suspense>
            </div>
          </div>
        </section>

        <section id="funcionalidades" aria-labelledby="funcionalidades-title" className="mx-auto grid max-w-6xl gap-6 px-4 py-8 sm:px-8 sm:py-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-12">
          <h2 id="funcionalidades-title" className="max-w-xs text-balance font-display text-2xl font-semibold tracking-tight sm:text-3xl">
            Qué puedes hacer en TIMIX
          </h2>
          <ul className="divide-y divide-outline-variant border-y border-outline-variant">
            {FUNCIONALIDADES.map(({ titulo, descripcion }) => (
              <li key={titulo} className="grid gap-1 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] sm:gap-4 sm:py-4">
                <h3 className="font-semibold">{titulo}</h3>
                <p className="text-sm leading-relaxed text-on-surface-variant">{descripcion}</p>
              </li>
            ))}
          </ul>
        </section>
      </main>

      <footer className="border-t border-outline-variant bg-surface-container-low">
        <div className="mx-auto flex max-w-6xl flex-wrap items-start justify-between gap-4 px-4 py-6 text-sm text-on-surface-variant sm:px-8">
          <div>
            <p className="font-semibold text-on-surface">Servicio Nacional de Aprendizaje — SENA</p>
            <p className="mt-1 max-w-md">Centro de Gestión de Mercados, Logística y Tecnologías de la Información</p>
            <p className="mt-1">Calle 52 No. 13-65 · Bogotá D.C.</p>
          </div>
          <div className="flex flex-col gap-2">
            <a href="https://historico.sena.edu.co/es-co/transparencia/Paginas/mecanismosContacto.aspx" target="_blank" rel="noopener noreferrer" className="font-medium text-primary underline-offset-4 hover:underline">Canales de atención del SENA</a>
            <a href="https://historico.sena.edu.co/es-co/transparencia/Paginas/habeas_data.aspx" target="_blank" rel="noopener noreferrer" className="font-medium text-primary underline-offset-4 hover:underline">Política de datos personales</a>
          </div>
        </div>
      </footer>
    </div>
  )
}
