import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { EditarBloqueImportado } from '../../../../src/components/horarios/EditarBloqueImportado'
import { apiGet, apiPut, ApiError } from '../../../../src/services/api'
import type { Ambiente, DiaSemana, Horario, Jornada, ResultadoAprendizaje, Usuario } from '../../../../src/types/api'

vi.mock('../../../../src/services/api', () => ({
  apiGet: vi.fn(),
  apiPut: vi.fn(),
  ApiError: class ApiError extends Error {
    detail: unknown
    constructor(message: string, detail?: unknown) {
      super(message)
      this.detail = detail
    }
  },
}))

const HORARIO: Horario = {
  idHorario: 9, horaInicio: '08:00:00', horaFin: '10:00:00', idJornada: 1, idTrimestre: 1,
  idAmbiente: 1, idInstructor: 'u1', idFicha: 1, idResultado: 1, dias: [1],
  fechaCreacion: '2026-01-01T00:00:00Z', fechaModificacion: '2026-01-01T00:00:00Z',
  activo: true, publicado: false,
  instructorNombre: 'Erick Granados', fichaCodigo: '3228973 B', ambienteNombre: 'Ambiente 101',
  resultadoCodigo: 'RA1', resultadoDescripcion: 'Resultado uno',
}
const DIAS: DiaSemana[] = [{ idDia: 1, nombreDia: 'Lunes' }, { idDia: 2, nombreDia: 'Martes' }]
const INSTRUCTOR: Usuario = {
  idUsuario: 'u2', nombre: 'Ana Ríos', email: 'ana@test.local', estado: 'activo',
  fechaRegistro: '2026-01-01', roles: [], especialidades: [], debeCambiarClave: false,
}
const AMBIENTE: Ambiente = { idAmbiente: 2, numeroAmbiente: 102, nombreAmbiente: 'Ambiente 102', tipoAmbiente: 'regular', estadoAmbiente: 'disponible', idSede: 1 }
const RESULTADO: ResultadoAprendizaje = { idResultado: 2, codigo: 'RA2', descripcion: 'Resultado dos', idCompetencia: 1, idGuia: null, horasAsignadas: null }
const JORNADA: Jornada = { idJornada: 2, nombreJornada: 'Tarde' }

function mockCatalogos() {
  vi.mocked(apiGet).mockImplementation((path: string) => {
    if (path === '/usuarios/instructores') return Promise.resolve([INSTRUCTOR])
    if (path === '/ambientes') return Promise.resolve([AMBIENTE])
    if (path === '/resultados-aprendizaje/') return Promise.resolve([RESULTADO])
    if (path === '/jornadas/') return Promise.resolve([JORNADA])
    return Promise.reject(new Error('no mockeado'))
  })
}

describe('EditarBloqueImportado', () => {
  beforeEach(() => {
    vi.mocked(apiGet).mockReset()
    vi.mocked(apiPut).mockReset()
  })

  it('carga los catálogos y permite cambiar instructor, ambiente, resultado, jornada, horas y días', async () => {
    mockCatalogos()
    vi.mocked(apiPut).mockResolvedValue({ ...HORARIO })
    const onGuardar = vi.fn()
    const usuario = userEvent.setup()
    render(<EditarBloqueImportado horario={HORARIO} diasSemana={DIAS} onGuardar={onGuardar} onCancelar={vi.fn()} />)

    await waitFor(() => expect(screen.queryByText('Cargando opciones…')).not.toBeInTheDocument())

    await usuario.selectOptions(screen.getByLabelText('Instructor del bloque'), 'u2')
    await usuario.selectOptions(screen.getByLabelText('Ambiente del bloque'), '2')
    await usuario.selectOptions(screen.getByLabelText('Resultado del bloque'), '2')
    await usuario.selectOptions(screen.getByLabelText('Jornada del bloque'), '2')
    await usuario.click(screen.getByLabelText('Martes'))
    await usuario.click(screen.getByLabelText('Lunes'))

    await usuario.click(screen.getByRole('button', { name: 'Guardar cambios' }))

    expect(apiPut).toHaveBeenCalledWith('/horarios/9', expect.objectContaining({
      idInstructor: 'u2', idAmbiente: 2, idResultado: 2, idJornada: 2, dias: [2], publicado: false,
    }))
    expect(onGuardar).toHaveBeenCalled()
  })

  it('exige al menos un día seleccionado', async () => {
    mockCatalogos()
    const usuario = userEvent.setup()
    render(<EditarBloqueImportado horario={HORARIO} diasSemana={DIAS} onGuardar={vi.fn()} onCancelar={vi.fn()} />)
    await waitFor(() => expect(screen.queryByText('Cargando opciones…')).not.toBeInTheDocument())

    await usuario.click(screen.getByLabelText('Lunes'))
    await usuario.click(screen.getByRole('button', { name: 'Guardar cambios' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Selecciona al menos un día.')
    expect(apiPut).not.toHaveBeenCalled()
  })

  it('exige que la hora de fin sea posterior a la de inicio', async () => {
    mockCatalogos()
    render(<EditarBloqueImportado horario={HORARIO} diasSemana={DIAS} onGuardar={vi.fn()} onCancelar={vi.fn()} />)
    await waitFor(() => expect(screen.queryByText('Cargando opciones…')).not.toBeInTheDocument())

    fireEventHoraFin('07:00')
    const usuario = userEvent.setup()
    await usuario.click(screen.getByRole('button', { name: 'Guardar cambios' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('La hora de fin debe ser posterior a la de inicio.')
  })

  function fireEventHoraFin(valor: string) {
    const input = screen.getByDisplayValue('10:00') as HTMLInputElement
    input.focus()
    // user.clear + type dispara el onChange real por cada caracter; más simple
    // y suficiente para esta prueba: setear el valor y despachar el evento.
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!
    setter.call(input, valor)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  }

  it('muestra el mensaje de error del backend si falla el guardado', async () => {
    mockCatalogos()
    vi.mocked(apiPut).mockRejectedValue(new ApiError('Conflicto de horario'))
    const usuario = userEvent.setup()
    render(<EditarBloqueImportado horario={HORARIO} diasSemana={DIAS} onGuardar={vi.fn()} onCancelar={vi.fn()} />)
    await waitFor(() => expect(screen.queryByText('Cargando opciones…')).not.toBeInTheDocument())

    await usuario.click(screen.getByRole('button', { name: 'Guardar cambios' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Conflicto de horario')
  })

  it('cancelar llama a onCancelar', async () => {
    mockCatalogos()
    const onCancelar = vi.fn()
    const usuario = userEvent.setup()
    render(<EditarBloqueImportado horario={HORARIO} diasSemana={DIAS} onGuardar={vi.fn()} onCancelar={onCancelar} />)

    await usuario.click(screen.getByRole('button', { name: 'Cancelar' }))

    expect(onCancelar).toHaveBeenCalled()
  })

  it('si fallan los catálogos, muestra el error y deshabilita Guardar', async () => {
    vi.mocked(apiGet).mockRejectedValue(new Error('caído'))
    render(<EditarBloqueImportado horario={HORARIO} diasSemana={DIAS} onGuardar={vi.fn()} onCancelar={vi.fn()} />)

    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudieron cargar las opciones de edición.')
    expect(screen.getByRole('button', { name: 'Guardar cambios' })).toBeDisabled()
  })
})
