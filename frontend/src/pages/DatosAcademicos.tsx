import { Link } from 'react-router-dom'
import { AppShell } from '../components/AppShell'

interface AccesoDatos {
  titulo: string
  descripcion: string
  ruta: string
  icono: string
}

const FORMACION: AccesoDatos[] = [
  { titulo: 'Programas', descripcion: 'Define la oferta de formación', ruta: '/programas', icono: 'account_tree' },
  { titulo: 'Temáticas', descripcion: 'Organiza competencias y resultados por programa', ruta: '/tematicas', icono: 'menu_book' },
  { titulo: 'Fichas', descripcion: 'Asocia cada grupo a un programa y período', ruta: '/fichas', icono: 'groups' },
  { titulo: 'Aprendices', descripcion: 'Consulta y carga integrantes de cada ficha', ruta: '/aprendices', icono: 'school' },
]

const RECURSOS: AccesoDatos[] = [
  { titulo: 'Sedes', descripcion: 'Ubica los espacios de formación', ruta: '/sedes', icono: 'location_city' },
  { titulo: 'Ambientes', descripcion: 'Administra aulas y talleres por sede', ruta: '/ambientes', icono: 'meeting_room' },
  { titulo: 'Instructores', descripcion: 'Consulta perfiles y carga docente', ruta: '/instructores', icono: 'badge' },
]

/** Entrada única para los catálogos que sostienen la programación académica. */
export function DatosAcademicos() {
  return (
    <AppShell activo="Datos académicos">
      <header className="mb-7 flex flex-wrap items-end justify-between gap-x-6 gap-y-4 border-b border-outline-variant pb-5 sm:mb-9 sm:pb-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-on-surface sm:text-4xl">Datos académicos</h1>
          <p className="mt-2 max-w-xl text-sm leading-6 text-on-surface-variant">
            Consulta la oferta formativa y los recursos para programar horarios.
          </p>
        </div>
        <Link to="/horarios/completos" className="inline-flex min-h-10 items-center gap-2 rounded-md border border-outline px-3 py-2 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-container">
          <span aria-hidden="true" className="material-symbols-outlined text-[18px]">calendar_month</span>
          Gestionar horarios
        </Link>
      </header>

      <div className="grid gap-8 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] xl:gap-10">
        <GrupoDatos titulo="Formación" accesos={FORMACION} />
        <GrupoDatos titulo="Recursos para programar" accesos={RECURSOS} />
      </div>
    </AppShell>
  )
}

function GrupoDatos({ titulo, accesos }: { titulo: string; accesos: AccesoDatos[] }) {
  return (
    <section aria-label={titulo} className="min-w-0">
      <h2 className="mb-3 text-lg font-semibold text-on-surface">{titulo}</h2>
      <ul className="divide-y divide-outline-variant border-y border-outline-variant bg-surface-container-lowest">
        {accesos.map((acceso) => (
          <li key={acceso.ruta}>
            <Link to={acceso.ruta} className="group flex min-h-[4.5rem] items-center gap-3 px-3 py-3 transition-colors hover:bg-surface-container-low focus-visible:outline-offset-[-2px] sm:px-4">
              <span aria-hidden="true" className="material-symbols-outlined shrink-0 text-[21px] text-primary">{acceso.icono}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-on-surface group-hover:text-primary">{acceso.titulo}</span>
                <span className="mt-0.5 block text-sm leading-5 text-on-surface-variant">{acceso.descripcion}</span>
              </span>
              <span aria-hidden="true" className="material-symbols-outlined shrink-0 text-[18px] text-primary">arrow_forward</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
