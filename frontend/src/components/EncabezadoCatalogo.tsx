import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

export function EncabezadoCatalogo({ titulo, descripcion, children }: {
  titulo: string
  descripcion: string
  children?: ReactNode
}) {
  return (
    <header className="mb-6 border-b border-outline-variant pb-5 sm:pb-6">
      <nav aria-label="Ruta de navegación" className="mb-3">
        <Link to="/datos-academicos" className="inline-flex min-h-8 items-center gap-1.5 text-sm font-medium text-primary hover:underline">
          <span aria-hidden="true" className="material-symbols-outlined text-[17px]">arrow_back</span>
          Datos académicos
        </Link>
      </nav>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-on-surface sm:text-4xl">{titulo}</h1>
          <p className="mt-2 text-sm leading-6 text-on-surface-variant">{descripcion}</p>
        </div>
        {children && <div className="flex min-w-0 flex-wrap items-center gap-2">{children}</div>}
      </div>
    </header>
  )
}
