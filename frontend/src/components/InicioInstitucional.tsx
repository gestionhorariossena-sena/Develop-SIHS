import type { ReactNode } from 'react'
import formacionCgmlti from '../assets/formacion-cgmlti.webp'

interface InicioInstitucionalProps {
  titulo: string
  descripcion: string
  meta?: string
  acciones?: ReactNode
}

/** Portada compartida de los espacios de inicio de cada rol. */
export function InicioInstitucional({ titulo, descripcion, meta, acciones }: InicioInstitucionalProps) {
  return (
    <section className="grid overflow-hidden rounded-xl bg-[#00324d] md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="flex flex-col justify-center px-4 py-5 text-white sm:px-6 sm:py-6">
        <h1 className="text-balance font-display text-2xl font-semibold leading-tight tracking-tight text-white sm:text-3xl">
          {titulo}
        </h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#e1edf2]">{descripcion}</p>
        {meta && <p className="mt-3 text-sm text-[#c3d9e4]">{meta}</p>}
        {acciones && <div className="mt-4 flex flex-wrap items-center gap-2">{acciones}</div>}
      </div>
      <figure className="relative min-w-0">
        <img
          src={formacionCgmlti}
          alt="Collage de aprendices y ambientes de formación"
          className="block h-32 w-full object-cover md:absolute md:inset-0 md:h-full"
          decoding="async"
        />
        <figcaption className="absolute right-2 bottom-2 rounded bg-[#00324d] px-2 py-1 text-xs text-white">
          Imagen ilustrativa generada con IA
        </figcaption>
      </figure>
    </section>
  )
}
