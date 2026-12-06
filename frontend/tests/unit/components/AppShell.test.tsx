import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { renderConProviders } from '../../helpers/renderConProviders'
import { AppShell } from '../../../src/components/AppShell'
import type { Notificacion, Usuario } from '../../../src/types/api'

const apiGetMock = vi.fn()
const apiPatchMock = vi.fn()
const apiPostMock = vi.fn()
vi.mock('../../../src/services/api', () => ({
  apiGet: (...args: unknown[]) => apiGetMock(...args),
  apiPatch: (...args: unknown[]) => apiPatchMock(...args),
  apiPost: (...args: unknown[]) => apiPostMock(...args),
}))

function crearPerfil(roles: string[]): Usuario {
  return {
    idUsuario: 'u1',
    nombre: 'Ana',
    email: 'ana@example.com',
    estado: 'activo',
    fechaRegistro: '2026-01-01',
    roles: roles.map((nombre, idx) => ({ idRol: idx + 1, nombre })),
    especialidades: [],
    debeCambiarClave: false,
  }
}

/** apiGet lo llama AppShell tanto para el perfil (`/usuarios/me`) como
 * para las notificaciones (`/notificaciones/`) -- discrimina por el
 * primer argumento para no devolver el perfil donde se espera un array. */
function mockearApiGet(perfil: Usuario, notificaciones: Notificacion[] = []) {
  apiGetMock.mockImplementation((ruta: string) => {
    if (ruta === '/notificaciones/') return Promise.resolve(notificaciones)
    return Promise.resolve(perfil)
  })
}

describe('AppShell', () => {
  beforeAll(() => {
    // jsdom no expone los métodos de apertura de HTMLDialogElement.
    HTMLDialogElement.prototype.showModal = function () { this.open = true }
    HTMLDialogElement.prototype.close = function () { this.open = false }
  })

  afterAll(() => {
    Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal')
    Reflect.deleteProperty(HTMLDialogElement.prototype, 'close')
  })

  it('abre el asistente desde la vista de coordinación y muestra su respuesta', async () => {
    mockearApiGet(crearPerfil(['Coordinador']))
    apiPostMock.mockResolvedValue({ respuesta: 'Un programa [1]', resultados: [{ tabla: 'programas', id: '1', contenido: 'Programa', referencia: 1 }] })
    renderConProviders(<AppShell activo="Inicio"><p>contenido</p></AppShell>)
    await screen.findByRole('button', { name: 'Datos académicos' })
    fireEvent.click(screen.getByRole('button', { name: 'Abrir asistente de consultas' }))
    fireEvent.change(await screen.findByLabelText('Escribe tu mensaje'), { target: { value: 'programa' } })
    fireEvent.click(screen.getByRole('button', { name: 'Enviar mensaje' }))
    expect(await screen.findByText(/Un programa \[1\]/)).toBeInTheDocument()
    expect(apiPostMock).toHaveBeenCalledWith('/asistente-rag/preguntar', { pregunta: 'programa' }, 120000)
    apiPostMock.mockResolvedValueOnce({ respuesta: 'Otra respuesta', resultados: [], tipo: 'conversacion' })
    fireEvent.change(screen.getByLabelText('Escribe tu mensaje'), { target: { value: '¿Y qué significa?' } })
    fireEvent.click(screen.getByRole('button', { name: 'Enviar mensaje' }))
    expect(await screen.findByText(/Otra respuesta/)).toBeInTheDocument()
    expect(apiPostMock).toHaveBeenLastCalledWith('/asistente-rag/preguntar', {
      pregunta: '¿Y qué significa?', historial: [{ rol: 'usuario', contenido: 'programa' }, { rol: 'asistente', contenido: 'Un programa [1]' }],
    }, 120000)
    expect(screen.getByText('Respuesta general · sin consulta a la base de SIHS')).toBeInTheDocument()
  })

  it('muestra el icono a aprendices sin conceder acceso a datos', async () => {
    mockearApiGet(crearPerfil(['Aprendiz']))
    renderConProviders(<AppShell activo="Inicio"><p>contenido</p></AppShell>)
    await screen.findByRole('button', { name: 'Mi trabajo' })
    fireEvent.click(screen.getByRole('button', { name: 'Abrir asistente de consultas' }))
    expect(screen.getByText('El asistente está disponible actualmente para coordinación y administración.')).toBeInTheDocument()
    expect(screen.queryByLabelText('Escribe tu mensaje')).not.toBeInTheDocument()
  })

  it('aplica el tema guardado en el backend aunque el navegador tenga otro (T-9)', async () => {
    localStorage.setItem('sihs-tema', 'claro')
    mockearApiGet({ ...crearPerfil(['Instructor']), preferenciaTema: 'oscuro' })
    renderConProviders(
      <AppShell activo="Inicio">
        <p>contenido</p>
      </AppShell>,
    )

    await waitFor(() => expect(document.documentElement).toHaveClass('dark'))
    expect(screen.getByRole('button', { name: 'Tema oscuro' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('cambiar el tema desde el navbar lo guarda en el backend (T-9)', async () => {
    localStorage.setItem('sihs-tema', 'claro')
    mockearApiGet(crearPerfil(['Aprendiz']))
    apiPatchMock.mockResolvedValue({ ...crearPerfil(['Aprendiz']), preferenciaTema: 'oscuro' })
    renderConProviders(
      <AppShell activo="Inicio">
        <p>contenido</p>
      </AppShell>,
    )
    await screen.findByRole('button', { name: 'Mi trabajo' })

    fireEvent.click(screen.getByRole('button', { name: 'Tema oscuro' }))

    expect(apiPatchMock).toHaveBeenCalledWith('/usuarios/me/preferencias', { tema: 'oscuro' })
    expect(document.documentElement).toHaveClass('dark')
  })

  it('un Aprendiz ve el grupo "Mi trabajo" con sus pantallas, en un desplegable propio del navbar', async () => {
    mockearApiGet(crearPerfil(['Aprendiz']))
    renderConProviders(
      <AppShell activo="Inicio">
        <p>contenido</p>
      </AppShell>,
    )

    const botonGrupo = await screen.findByRole('button', { name: 'Mi trabajo' })
    fireEvent.click(botonGrupo)

    for (const etiqueta of ['Mi horario', 'Mis instructores', 'Notificaciones']) {
      expect(screen.getByRole('link', { name: etiqueta })).toBeInTheDocument()
    }
  })

  // Desde que pasar lista es suyo, el Instructor tiene dos pantallas en
  // "Mi trabajo" (horario y asistencia), así que el grupo ya no se
  // renderiza como link plano sino como desplegable.
  it('un Instructor ve su horario y su asistencia en el grupo "Mi trabajo"', async () => {
    mockearApiGet(crearPerfil(['Instructor']))
    renderConProviders(
      <AppShell activo="Inicio">
        <p>contenido</p>
      </AppShell>,
    )

    const botonGrupo = await screen.findByRole('button', { name: 'Mi trabajo' })
    fireEvent.click(botonGrupo)

    expect(screen.getByRole('link', { name: 'Mi horario' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Asistencia' })).toBeInTheDocument()
  })

  it('un Coordinador no ve el grupo "Mi trabajo" ni sus pantallas exclusivas de Aprendiz/Instructor', async () => {
    mockearApiGet(crearPerfil(['Coordinador']))
    renderConProviders(
      <AppShell activo="Inicio">
        <p>contenido</p>
      </AppShell>,
    )

    await screen.findByRole('button', { name: 'Programación' })

    expect(screen.queryByRole('button', { name: 'Mi trabajo' })).not.toBeInTheDocument()
    expect(screen.queryByText('Mi horario')).not.toBeInTheDocument()
    expect(screen.queryByText('Mensajes Docentes')).not.toBeInTheDocument()
    // "Notificaciones" (Centro de Notificaciones del Aprendiz) y "Avisos y
    // Eventos" son exclusivas de Aprendiz -- ocultas para Coordinador.
    expect(screen.queryByText('Avisos y Eventos')).not.toBeInTheDocument()
  })

  it('un Administrador ve "Solicitudes de acceso" dentro de Administración', async () => {
    mockearApiGet(crearPerfil(['Administrador']))
    renderConProviders(
      <AppShell activo="Inicio">
        <p>contenido</p>
      </AppShell>,
    )

    const botonGrupo = await screen.findByRole('button', { name: 'Administración' })
    fireEvent.click(botonGrupo)

    expect(screen.getByRole('link', { name: 'Solicitudes de acceso' })).toBeInTheDocument()
  })

  it('un Coordinador no encuentra "Solicitudes de acceso" (soloAdmin)', async () => {
    mockearApiGet(crearPerfil(['Coordinador']))
    renderConProviders(
      <AppShell activo="Inicio">
        <p>contenido</p>
      </AppShell>,
    )

    await screen.findByRole('button', { name: 'Programación' })
    fireEvent.click(screen.getByRole('button', { name: 'Buscar módulo' }))
    const dialogo = screen.getByRole('dialog', { name: 'Buscar módulo' })
    fireEvent.change(within(dialogo).getByPlaceholderText('Buscar módulo'), { target: { value: 'solicitudes de acceso' } })

    expect(within(dialogo).getByText('No hay módulos que coincidan')).toBeInTheDocument()
  })

  it('ofrece un buscador de módulos con solo los destinos permitidos por rol', async () => {
    mockearApiGet(crearPerfil(['Administrador']))
    renderConProviders(<AppShell activo="Inicio"><p>contenido</p></AppShell>)
    await screen.findByRole('button', { name: 'Programación' })

    fireEvent.click(screen.getByRole('button', { name: 'Buscar módulo' }))
    const dialogo = screen.getByRole('dialog', { name: 'Buscar módulo' })
    const buscador = within(dialogo).getByPlaceholderText('Buscar módulo')

    fireEvent.change(buscador, { target: { value: 'crear' } })

    expect(within(dialogo).getByRole('link', { name: 'Crear horario' })).toHaveAttribute('href', '/horarios/nuevo')
    expect(within(dialogo).queryByText('Mi asistencia')).not.toBeInTheDocument()
  })

  it('consulta de nuevo las notificaciones persistidas al abrir la campana', async () => {
    mockearApiGet(crearPerfil(['Coordinador']))
    renderConProviders(<AppShell activo="Inicio"><p>contenido</p></AppShell>)
    await screen.findByRole('button', { name: 'Programación' })
    await waitFor(() => expect(apiGetMock).toHaveBeenCalledWith('/notificaciones/'))
    const llamadasAntesDeAbrir = apiGetMock.mock.calls.filter(([ruta]) => ruta === '/notificaciones/').length
    fireEvent.click(screen.getByRole('button', { name: 'Notificaciones' }))
    await waitFor(() => expect(apiGetMock.mock.calls.filter(([ruta]) => ruta === '/notificaciones/').length).toBeGreaterThan(llamadasAntesDeAbrir))
  })
})
