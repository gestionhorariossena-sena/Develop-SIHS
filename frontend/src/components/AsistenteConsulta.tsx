import { lazy, Suspense, useContext, useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { apiPost } from '../services/api'
import { ChatContext, type FuenteChat } from '../context/chat-context'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

const MascotaTimix3D = lazy(() => import('./MascotaTimix3D'))

const EJEMPLOS = ['¿Cuántos horarios hay?', '¿Cuántos instructores hay?', '¿Qué es una competencia?']

export function AsistenteConsulta() {
  const campoId = useId()
  const finalRef = useRef<HTMLDivElement>(null)
  const [pregunta, setPregunta] = useState('')
  const { turnos, setTurnos } = useContext(ChatContext)!
  const [error, setError] = useState('')
  const [cargando, setCargando] = useState(false)

  useEffect(() => {
    if (turnos.length > 0 || cargando) {
      const reducirMovimiento = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      finalRef.current?.scrollIntoView?.({ behavior: reducirMovimiento ? 'instant' : 'smooth', block: 'end' })
    }
  }, [turnos, cargando])

  async function enviar(mensaje: string) {
    mensaje = mensaje.trim()
    if (!mensaje || cargando) return
    setCargando(true)
    setError('')
    const historial = turnos.slice(-3).flatMap(turno => [
      { rol: 'usuario', contenido: turno.pregunta.slice(0, 1000) },
      { rol: 'asistente', contenido: turno.respuesta.slice(0, 1000) },
    ])
    try {
      const cuerpo = historial.length ? { pregunta: mensaje, historial } : { pregunta: mensaje }
      const dato = await apiPost<{ respuesta: string; resultados: FuenteChat[]; tipo?: string }>('/asistente-rag/preguntar', cuerpo, 120000)
      setTurnos(anteriores => [...anteriores, { pregunta: mensaje, ...dato }])
      setPregunta('')
    } catch {
      setError('No pude enviar tu mensaje. Revisa la conexión e inténtalo de nuevo.')
    } finally {
      setCargando(false)
    }
  }

  function alEnviar(evento: FormEvent) {
    evento.preventDefault()
    void enviar(pregunta)
  }

  function alPulsar(evento: KeyboardEvent<HTMLTextAreaElement>) {
    if (evento.key === 'Enter' && !evento.shiftKey && !evento.nativeEvent.isComposing) {
      evento.preventDefault()
      void enviar(pregunta)
    }
  }

  return <div className="mx-auto flex w-full max-w-3xl flex-col text-on-surface">
    <header className="flex items-center gap-3 border-b border-outline-variant pb-4">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary text-on-primary" aria-hidden="true"><span className="material-symbols-outlined">forum</span></span>
      <div>
        <h1 className="text-lg font-semibold leading-tight">Asistente TIMIX</h1>
        <p className="mt-1 text-xs text-on-surface-variant">Consultas académicas y conversación</p>
      </div>
      {turnos.length > 0 && <button type="button" onClick={() => { setTurnos([]); setError('') }} disabled={cargando} className="ml-auto rounded-md px-2 py-1.5 text-xs font-medium text-primary hover:bg-surface-container disabled:opacity-50">Nueva conversación</button>}
    </header>

    <div className="min-h-[220px] max-h-[min(48dvh,440px)] overflow-y-auto py-4 sm:py-5" aria-label="Conversación" aria-live="polite">
      {turnos.length === 0 && !cargando && <div className="py-1 sm:py-3">
        <div className="flex items-center gap-4 sm:gap-6">
          <div className="size-24 shrink-0 rounded-2xl bg-surface-container-low sm:size-32">
            <Suspense fallback={<div className="grid size-full place-items-center" aria-hidden="true"><span className="material-symbols-outlined text-[44px] text-primary">smart_toy</span></div>}>
              <MascotaTimix3D />
            </Suspense>
          </div>
          <div>
            <h2 className="text-lg font-semibold">Hola, ¿en qué te ayudo?</h2>
            <p className="mt-2 text-sm leading-6 text-on-surface-variant">Puedes conversar conmigo o consultar programas, fichas, horarios e instructores disponibles en TIMIX.</p>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2 sm:mt-5">
          {EJEMPLOS.map(ejemplo => <button key={ejemplo} type="button" onClick={() => void enviar(ejemplo)} className="rounded-lg border border-outline-variant px-3 py-2 text-left text-sm hover:bg-surface-container focus-visible:outline-2 focus-visible:outline-primary">{ejemplo}</button>)}
        </div>
      </div>}
      <div className="space-y-5">
        {turnos.map((turno, indice) => <article key={indice} className="space-y-4">
          <div className="flex justify-end"><p className="max-w-[88%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-primary px-4 py-3 text-sm leading-6 text-on-primary"><span className="sr-only">Tú: </span>{turno.pregunta}</p></div>
          <div className="flex items-start gap-2.5">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-surface-container text-primary" aria-hidden="true"><span className="material-symbols-outlined text-[18px]">forum</span></span>
            <div className="min-w-0 flex-1 pt-1">
              <div className="space-y-2 text-sm leading-6 [&_a]:text-primary [&_a]:underline [&_blockquote]:border-l-2 [&_blockquote]:border-primary [&_blockquote]:pl-3 [&_code]:rounded [&_code]:bg-surface-container [&_code]:px-1 [&_h1]:text-lg [&_h1]:font-semibold [&_h2]:font-semibold [&_h3]:font-semibold [&_li]:ml-5 [&_ol]:list-decimal [&_p]:mb-2 [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-surface-container [&_pre]:p-3 [&_table]:block [&_table]:overflow-x-auto [&_td]:border [&_td]:border-outline-variant [&_td]:p-2 [&_th]:border [&_th]:border-outline-variant [&_th]:p-2 [&_ul]:list-disc">
                <span className="sr-only">Asistente: </span>
                <ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml components={{ img: () => null, a: ({ children, href }) => <a href={href} target="_blank" rel="noopener noreferrer">{children}</a> }}>{turno.respuesta}</ReactMarkdown>
              </div>
              {turno.tipo === 'conversacion' && <p className="mt-2 text-xs text-on-surface-variant">Respuesta general · sin consulta a la base de TIMIX</p>}
              {turno.resultados.length > 0 && <details className="mt-3 rounded-lg border border-outline-variant"><summary className="cursor-pointer px-3 py-2 text-sm font-medium text-primary">Fuentes ({turno.resultados.length})</summary><ul className="space-y-2 border-t border-outline-variant p-3">{turno.resultados.map(item => <li key={`${item.tabla}:${item.id}`} className="text-sm"><p>{item.contenido}</p><p className="mt-1 text-xs text-on-surface-variant">[{item.referencia}] {item.tabla}, registro {item.id}</p></li>)}</ul></details>}
            </div>
          </div>
        </article>)}
        {cargando && <p className="flex items-center gap-2 text-sm text-on-surface-variant" role="status"><span className="material-symbols-outlined text-[18px]" aria-hidden="true">more_horiz</span>Preparando respuesta…</p>}
        <div ref={finalRef} />
      </div>
    </div>
    <form onSubmit={alEnviar} className="border-t border-outline-variant pt-4">
      <label htmlFor={campoId} className="sr-only">Escribe tu mensaje</label>
      <div className="flex items-end gap-2 rounded-xl border border-outline-variant bg-surface-container-lowest p-2 focus-within:border-primary">
        <textarea id={campoId} value={pregunta} onChange={e => setPregunta(e.target.value)} onKeyDown={alPulsar} placeholder="Escribe tu mensaje…" maxLength={2000} rows={2} className="min-w-0 flex-1 resize-none bg-transparent px-2 py-1 text-sm outline-none" />
        <button type="submit" disabled={cargando || !pregunta.trim()} aria-label="Enviar mensaje" className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-primary text-on-primary disabled:opacity-40"><span className="material-symbols-outlined text-[20px]" aria-hidden="true">send</span></button>
      </div>
      <p className="mt-2 text-xs text-on-surface-variant">Enter para enviar · Mayús + Enter para nueva línea</p>
    </form>
    {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
  </div>
}
