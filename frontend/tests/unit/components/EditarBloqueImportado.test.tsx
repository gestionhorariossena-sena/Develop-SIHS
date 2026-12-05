import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { EditarBloqueImportado } from '../../../src/components/horarios/EditarBloqueImportado'
import type { Horario } from '../../../src/types/api'

const { get, put } = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn() }))
vi.mock('../../../src/services/api', () => ({
  apiGet: get,
  apiPut: put,
  ApiError: class ApiError extends Error {
    constructor(public status: number, message: string, public detail: unknown = null) { super(message) }
  },
}))
import { ApiError } from '../../../src/services/api'

const horario: Horario = {
  idHorario: 7, horaInicio: '06:15:00', horaFin: '09:00:00',
  idJornada: 1, idTrimestre: 1, idAmbiente: 1, idInstructor: 'u1',
  idFicha: 1, idResultado: 1, dias: [1], activo: true, publicado: true,
  fechaCreacion: '2026-01-01T00:00:00Z', fechaModificacion: '2026-01-01T00:00:00Z',
  instructorNombre: 'Instructor actual', ambienteNombre: 'Ambiente actual',
  resultadoDescripcion: 'Resultado actual',
}
const dias = [{ idDia: 1, nombreDia: 'Lunes' }, { idDia: 2, nombreDia: 'Martes' }]

function montar() {
  const onGuardar = vi.fn()
  const onCancelar = vi.fn()
  render(<EditarBloqueImportado horario={horario} diasSemana={dias} onGuardar={onGuardar} onCancelar={onCancelar} />)
  return { onGuardar, onCancelar }
}
const guardar = () => screen.getByRole('button', { name: 'Guardar cambios' })

describe('EditarBloqueImportado — contratos de edición', () => {
  beforeEach(() => {
    get.mockReset()
    put.mockReset()
    get.mockImplementation((path: string) => Promise.resolve(({
      '/usuarios/instructores': [{ idUsuario: 'u1', nombre: 'Actual' }, { idUsuario: 'u2', nombre: 'Alternativo' }],
      '/ambientes': [{ idAmbiente: 1, nombreAmbiente: 'Sala 1' }, { idAmbiente: 2, nombreAmbiente: 'Sala 2' }],
      '/resultados-aprendizaje/': [{ idResultado: 1, codigo: 'R1', descripcion: 'Inicial' }, { idResultado: 2, codigo: 'R2', descripcion: 'Nuevo' }],
      '/jornadas/': [{ idJornada: 1, nombreJornada: 'Mañana' }, { idJornada: 2, nombreJornada: 'Tarde' }],
    } as Record<string, unknown[]>)[path] ?? []))
  })

  it('edita todos los campos y conserva la publicación y la ficha', async () => {
    const usuario = userEvent.setup()
    const { onGuardar } = montar()
    await waitFor(() => expect(guardar()).toBeEnabled())
    await usuario.selectOptions(screen.getByLabelText('Instructor del bloque'), 'u2')
    await usuario.selectOptions(screen.getByLabelText('Ambiente del bloque'), '2')
    await usuario.selectOptions(screen.getByLabelText('Resultado del bloque'), '2')
    await usuario.selectOptions(screen.getByLabelText('Jornada del bloque'), '2')
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '12:00' } })
    fireEvent.change(screen.getByLabelText('Hasta'), { target: { value: '15:00' } })
    await usuario.click(screen.getByRole('checkbox', { name: 'Martes' }))
    await usuario.click(screen.getByRole('checkbox', { name: 'Lunes' }))
    const payload = {
      horaInicio: '12:00:00', horaFin: '15:00:00', idJornada: 2,
      idTrimestre: 1, idAmbiente: 2, idInstructor: 'u2', idFicha: 1,
      idResultado: 2, dias: [2], publicado: true,
    }
    const actualizado = { ...horario, ...payload }
    put.mockResolvedValue(actualizado)
    await usuario.click(guardar())
    expect(put).toHaveBeenCalledExactlyOnceWith('/horarios/7', payload)
    await waitFor(() => expect(onGuardar).toHaveBeenCalledExactlyOnceWith(actualizado))
  })

  it('rechaza días vacíos y horas invertidas sin llamar al backend', async () => {
    const usuario = userEvent.setup()
    montar()
    await waitFor(() => expect(guardar()).toBeEnabled())
    await usuario.click(screen.getByRole('checkbox', { name: 'Lunes' }))
    await usuario.click(guardar())
    expect(screen.getByRole('alert')).toHaveTextContent('Selecciona al menos un día.')
    await usuario.click(screen.getByRole('checkbox', { name: 'Martes' }))
    fireEvent.change(screen.getByLabelText('Hasta'), { target: { value: '05:00' } })
    await usuario.click(guardar())
    expect(screen.getByRole('alert')).toHaveTextContent('La hora de fin debe ser posterior')
    expect(put).not.toHaveBeenCalled()
  })

  it('bloquea el guardado si no se cargan los catálogos y permite cancelar', async () => {
    get.mockRejectedValue(new Error('sin conexión'))
    const { onCancelar } = montar()
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudieron cargar las opciones')
    expect(guardar()).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(onCancelar).toHaveBeenCalledOnce()
    expect(put).not.toHaveBeenCalled()
  })

  it('muestra el conflicto del backend sin notificar un guardado exitoso', async () => {
    const { onGuardar } = montar()
    await waitFor(() => expect(guardar()).toBeEnabled())
    put.mockRejectedValue(new ApiError(409, 'Conflicto', { mensajes: ['Instructor ocupado', 'Ambiente ocupado'] }))
    // El constructor simulado respeta la firma del servicio real.
    await userEvent.click(guardar())
    expect(await screen.findByRole('alert')).toHaveTextContent('Instructor ocupado Ambiente ocupado')
    expect(onGuardar).not.toHaveBeenCalled()
    expect(guardar()).toBeEnabled()
  })
})
