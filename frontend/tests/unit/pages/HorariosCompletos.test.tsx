import { describe, expect, it, vi } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderConProviders } from '../../helpers/renderConProviders'
import { HorariosCompletos } from '../../../src/pages/HorariosCompletos'
import type { Ambiente, AuditoriaCrucesResponse, CargaSemanal, DiaSemana, Ficha, Horario, Sede, Trimestre, Usuario } from '../../../src/types/api'

const FICHA: Ficha = {
  idFicha: 1,
  codigoFicha: '3228973 B',
  idPrograma: 1,
  idTrimestre: 1,
  idSede: null,
  sede: null,
  programa: { idPrograma: 1, codigoPrograma: 'ADSO', nombrePrograma: 'Análisis y Desarrollo de Software', nivelFormacion: 'Tecnólogo', activo: true, idCoordinacion: 1 },
  trimestre: { idTrimestre: 1, nombre: 'Trimestre 1', fechaInicio: '2026-01-01', fechaFin: '2026-03-31', estado: 'activo' },
  aprendicesTotales: 30,
  jornadas: ['Mañana'],
}

const INSTRUCTOR: Usuario = {
  idUsuario: 'u1',
  nombre: 'Erick Granados',
  email: 'erick@example.com',
  estado: 'activo',
  fechaRegistro: '2026-01-01',
  tipoContrato: 'Planta',
  roles: [{ idRol: 1, nombre: 'Instructor' }],
  especialidades: [],
  debeCambiarClave: false,
}

const AMBIENTE: Ambiente = { idAmbiente: 1, numeroAmbiente: 101, nombreAmbiente: 'Ambiente 101', tipoAmbiente: 'regular', estadoAmbiente: 'disponible', idSede: 1 }
const SEDE: Sede = { idSede: 1, nombreSede: 'Sede principal', direccion: null, tipoSede: 'principal' }
const TRIMESTRE: Trimestre = { idTrimestre: 1, nombre: 'Trimestre 1', fechaInicio: '2026-01-01', fechaFin: '2026-03-31', estado: 'activo' }
const DIAS: DiaSemana[] = [{ idDia: 1, nombreDia: 'Lunes' }, { idDia: 2, nombreDia: 'Martes' }]
const CARGA_SEMANAL: CargaSemanal = { idUsuario: 'u1', tipoContrato: 'Planta', horasAsignadas: 10, horasMaximas: 40 }

const HORARIO: Horario = {
  idHorario: 7, horaInicio: '06:15:00', horaFin: '09:00:00', idJornada: 1, idTrimestre: 1,
  idAmbiente: 1, idInstructor: 'u1', idFicha: 1, idResultado: 1, dias: [1], fechaCreacion: '2026-01-01T00:00:00Z', fechaModificacion: '2026-01-01T00:00:00Z', activo: true, publicado: true,
  instructorNombre: 'Erick Granados', fichaCodigo: '3228973 B', ambienteNombre: 'Ambiente 101',
  resultadoCodigo: 'CPL18', resultadoDescripcion: 'Gestión de inventarios',
}

const OTRO_HORARIO: Horario = {
  idHorario: 8, horaInicio: '12:00:00', horaFin: '15:00:00', idJornada: 2, idTrimestre: 1,
  idAmbiente: 1, idInstructor: 'u2', idFicha: 1, idResultado: 1, dias: [2], fechaCreacion: '2026-01-01T00:00:00Z', fechaModificacion: '2026-01-01T00:00:00Z', activo: true, publicado: true,
  instructorNombre: 'Fredy Ardila', fichaCodigo: '9999999', ambienteNombre: 'Taller Industrial',
  resultadoCodigo: 'RA-2', resultadoDescripcion: null,
}

const apiGetMock = vi.fn()
const apiPostMock = vi.fn()
vi.mock('../../../src/services/api', () => ({
  apiGet: (...args: unknown[]) => apiGetMock(...args),
  apiPost: (...args: unknown[]) => apiPostMock(...args),
  ApiError: class ApiError extends Error {},
}))

function mockeaBase(horarios: Horario[] = [HORARIO], instructores: Usuario[] = [INSTRUCTOR], periodos: Trimestre[] = [TRIMESTRE]) {
  apiGetMock.mockImplementation((path: string) => {
    if (path === '/horarios/') return Promise.resolve(horarios)
    if (path === '/fichas/') return Promise.resolve([FICHA])
    if (path === '/usuarios/') return Promise.resolve(instructores)
    if (path === '/ambientes') return Promise.resolve([AMBIENTE])
    if (path === '/sedes') return Promise.resolve([SEDE])
    if (path === '/trimestres/') return Promise.resolve(periodos)
    if (path === '/dias-semana/') return Promise.resolve(DIAS)
    if (path === '/horarios/auditoria-cruces') return Promise.resolve({ conflictos: [], resumen: { totalCruces: 0, tipos: [] } })
    if (path === '/usuarios/u1/carga-semanal') return Promise.resolve(CARGA_SEMANAL)
    if (path === '/resultados-aprendizaje/') return Promise.resolve([{ idResultado: 1, codigo: 'CPL18', descripcion: 'Gestión de inventarios', idCompetencia: 1, idGuia: null, horasAsignadas: null }])
    if (path === '/jornadas/') return Promise.resolve([{ idJornada: 1, nombreJornada: 'Mañana' }])
    return Promise.reject(new Error('no mockeado en este test'))
  })
}

describe('HorariosCompletos', () => {
  it('carga los horarios desde el backend y los muestra en la tabla', async () => {
    mockeaBase()
    renderConProviders(<HorariosCompletos />)

    expect(await screen.findByText('3228973 B')).toBeInTheDocument()
    expect(apiGetMock).toHaveBeenCalledWith('/horarios/')
    expect(screen.getByText('1 de 1 horarios')).toBeInTheDocument()
  })

  it('mantiene las entradas Lista, Calendario y Conflictos sin abrir un drawer', async () => {
    mockeaBase()
    renderConProviders(<HorariosCompletos />)
    await screen.findByText('3228973 B')

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Lista' })).toHaveAttribute('href', '/horarios/completos')
    expect(screen.getByRole('link', { name: 'Calendario' })).toHaveAttribute('href', '/calendario?vista=calendario')
    expect(screen.getByRole('link', { name: 'Conflictos' })).toHaveAttribute('href', '/horarios/auditoria?vista=conflictos')
    expect(screen.getAllByRole('columnheader')).toHaveLength(8)
  })

  it('cambia entre Bloques y las tres perspectivas sin perder filtros compartidos ni el drawer en la URL', async () => {
    mockeaBase()
    const usuario = userEvent.setup()
    renderConProviders(<HorariosCompletos />, ['/horarios/completos?q=Erick&jornada=manana&idTrimestre=1&estado=publicado&idHorario=7'])
    expect(await screen.findByRole('dialog', { name: 'Horario #7' })).toBeInTheDocument()

    for (const [perspectiva, etiqueta] of [['ficha', 'Por ficha'], ['instructor', 'Por instructor'], ['ambiente', 'Por ambiente']] as const) {
      await usuario.click(screen.getByRole('button', { name: etiqueta }))
      expect(screen.getByLabelText(new RegExp(`Seleccionar ${perspectiva}`))).toBeInTheDocument()
      const calendario = screen.getByRole('link', { name: 'Calendario' })
      expect(calendario).toHaveAttribute('href', expect.stringContaining(`perspectiva=${perspectiva}`))
      expect(calendario).toHaveAttribute('href', expect.stringContaining('q=Erick'))
      expect(calendario).toHaveAttribute('href', expect.stringContaining('idHorario=7'))
      expect(screen.getByRole('dialog', { name: 'Horario #7' })).toBeInTheDocument()
    }

    await usuario.click(screen.getByRole('button', { name: 'Bloques' }))
    expect(screen.getAllByRole('columnheader')).toHaveLength(8)
    expect(screen.getByRole('link', { name: 'Calendario' })).toHaveAttribute('href', expect.stringContaining('q=Erick'))
  })

  it.each([
    ['/horarios/completos?idHorario=7', 'Bloques'],
    ['/horarios/completos?perspectiva=ficha&idFicha=1&idHorario=7', 'Por ficha'],
    ['/horarios/completos?perspectiva=instructor&idInstructor=u1&idHorario=7', 'Por instructor'],
    ['/horarios/completos?perspectiva=ambiente&idAmbiente=1&idHorario=7', 'Por ambiente'],
  ])('abre el drawer desde %s', async (ruta, perspectiva) => {
    mockeaBase()
    renderConProviders(<HorariosCompletos />, [ruta])
    expect(await screen.findByRole('dialog', { name: 'Horario #7' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: perspectiva })).toBeInTheDocument()
  })

  it('muestra Conflictos contextuales provenientes de la auditoría real, incluyendo carga y error', async () => {
    let resolverAuditoria: ((respuesta: AuditoriaCrucesResponse) => void) | undefined
    mockeaBase()
    apiGetMock.mockImplementation((path: string) => {
      if (path === '/horarios/auditoria-cruces') return new Promise<AuditoriaCrucesResponse>((resolve) => { resolverAuditoria = resolve })
      if (path === '/horarios/') return Promise.resolve([HORARIO])
      if (path === '/fichas/') return Promise.resolve([FICHA])
      if (path === '/usuarios/') return Promise.resolve([INSTRUCTOR])
      if (path === '/ambientes') return Promise.resolve([AMBIENTE])
      if (path === '/sedes') return Promise.resolve([SEDE])
      if (path === '/trimestres/') return Promise.resolve([TRIMESTRE])
      if (path === '/dias-semana/') return Promise.resolve(DIAS)
      return Promise.reject(new Error('no mockeado'))
    })
    renderConProviders(<HorariosCompletos />, ['/horarios/completos?perspectiva=ficha&idFicha=1'])
    expect(await screen.findByText('Cargando Conflictos del contexto…')).toBeInTheDocument()
    resolverAuditoria?.({ conflictos: [{ idHorario: 7, idHorarioExistente: null, tipo: 'cruce_ficha', mensaje: 'Cruce real de ficha', idFicha: 1 }], resumen: { totalCruces: 1, tipos: ['cruce_ficha'] } })
    expect(await screen.findByText('Cruce real de ficha')).toBeInTheDocument()

    cleanup()
    apiGetMock.mockImplementation((path: string) => path === '/horarios/auditoria-cruces' ? Promise.reject(new Error('falló auditoría')) : path === '/horarios/' ? Promise.resolve([HORARIO]) : path === '/fichas/' ? Promise.resolve([FICHA]) : path === '/usuarios/' ? Promise.resolve([INSTRUCTOR]) : path === '/ambientes' ? Promise.resolve([AMBIENTE]) : path === '/sedes' ? Promise.resolve([SEDE]) : path === '/trimestres/' ? Promise.resolve([TRIMESTRE]) : path === '/dias-semana/' ? Promise.resolve(DIAS) : Promise.reject(new Error('no mockeado')))
    renderConProviders(<HorariosCompletos />, ['/horarios/completos?perspectiva=ambiente&idAmbiente=1'])
    expect(await screen.findByText(/No se pudo consultar los Conflictos/)).toBeInTheDocument()
  })

  it('el buscador filtra por ficha, programa, instructor o ambiente', async () => {
    mockeaBase([HORARIO, OTRO_HORARIO])
    const usuario = userEvent.setup()
    renderConProviders(<HorariosCompletos />)
    await screen.findByText('3228973 B')

    await usuario.type(screen.getByLabelText('Buscar'), 'Taller')

    expect(within(screen.getByRole('table')).queryByText('Erick Granados')).not.toBeInTheDocument()
    expect(within(screen.getByRole('table')).getByText('Fredy Ardila')).toBeInTheDocument()
  })

  it('filtra por jornada y por trimestre', async () => {
    mockeaBase([HORARIO, OTRO_HORARIO])
    const usuario = userEvent.setup()
    renderConProviders(<HorariosCompletos />)
    await screen.findByText('3228973 B')
    expect(within(screen.getByRole('table')).getByText('Fredy Ardila')).toBeInTheDocument()

    await usuario.selectOptions(screen.getByLabelText('Jornada'), 'Tarde')

    expect(within(screen.getByRole('table')).queryByText('Erick Granados')).not.toBeInTheDocument()
    expect(within(screen.getByRole('table')).getByText('Fredy Ardila')).toBeInTheDocument()

    await usuario.selectOptions(screen.getByLabelText('Jornada'), 'Todas')
    await usuario.click(screen.getByRole('button', { name: 'Más filtros' }))
    await usuario.selectOptions(within(screen.getByRole('region', { name: 'Filtros de horarios' })).getByLabelText('Período académico'), 'Trimestre 1')

    expect(within(screen.getByRole('table')).getByText('Erick Granados')).toBeInTheDocument()
    expect(within(screen.getByRole('table')).getByText('Fredy Ardila')).toBeInTheDocument()
  })

  it('sincroniza filtros, página y drawer con la URL', async () => {
    mockeaBase([HORARIO, OTRO_HORARIO])
    const usuario = userEvent.setup()
    renderConProviders(<HorariosCompletos />, ['/horarios/completos?q=Erick&jornada=manana&pagina=2'])
    expect(await screen.findByRole('button', { name: 'Ver detalle del horario de la ficha 3228973 B' })).toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: 'Ver detalle del horario de la ficha 3228973 B' }))
    expect(await screen.findByRole('dialog', { name: 'Horario #7' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Calendario' })).toHaveAttribute('href', expect.stringContaining('q=Erick'))
    expect(screen.getByRole('link', { name: 'Calendario' })).toHaveAttribute('href', expect.stringContaining('idHorario=7'))
  })

  it('clic en una fila abre una tarjeta central sin retirar la tabla', async () => {
    mockeaBase()
    const usuario = userEvent.setup()
    renderConProviders(<HorariosCompletos />)
    await screen.findByText('3228973 B')

    await usuario.click(screen.getAllByText('3228973 B')[0])

    const drawer = await screen.findByRole('dialog', { name: 'Horario #7' })
    expect(drawer).toHaveClass('max-w-5xl', 'rounded-2xl')
    expect(within(drawer).getByText('Bloque #7 · Ficha 3228973 B')).toBeInTheDocument()
    expect(within(drawer).getByRole('link', { name: 'Ver registro de cambios' })).toHaveAttribute('href', '/horarios/historial?idHorario=7')
    expect(within(drawer).getByText('Competencia')).toBeInTheDocument()
    expect(within(drawer).getByText('Resultado de aprendizaje (RAP)')).toBeInTheDocument()
    expect(within(drawer).getByText('Carga semanal')).toBeInTheDocument()
    expect(within(drawer).getByText(/CPL18 · Gestión de inventarios/)).toBeInTheDocument()
    expect(within(drawer).getByText('Horario semanal')).toBeInTheDocument()

    expect(await within(drawer).findByText('10h / 40h')).toBeInTheDocument()
    expect(screen.getAllByRole('columnheader')).toHaveLength(8)
  })

  it('centraliza la publicación y edición del bloque en su tarjeta de gestión', async () => {
    mockeaBase()
    const usuario = userEvent.setup()
    renderConProviders(<HorariosCompletos />)
    await usuario.click(await screen.findByRole('button', { name: 'Ver detalle del horario de la ficha 3228973 B' }))
    const detalle = screen.getByRole('dialog', { name: 'Horario #7' })
    expect(within(detalle).getByText('Visible para el instructor')).toBeInTheDocument()
    expect(within(detalle).getByRole('button', { name: 'Retirar de publicación' })).toBeInTheDocument()
    expect(within(detalle).getByRole('button', { name: 'Modificar bloque' })).toBeInTheDocument()
  })

  it('permite expandir un horario con el teclado y anuncia su estado', async () => {
    mockeaBase()
    const usuario = userEvent.setup()
    renderConProviders(<HorariosCompletos />)
    const boton = await screen.findByRole('button', { name: 'Ver detalle del horario de la ficha 3228973 B' })

    boton.focus()
    await usuario.keyboard('{Enter}')

    expect(await screen.findByRole('dialog', { name: 'Horario #7' })).toBeInTheDocument()
    expect(boton).toHaveAttribute('aria-expanded', 'true')
  })

  it('enlaza las perspectivas de ficha, instructor y ambiente', async () => {
    mockeaBase()
    const usuario = userEvent.setup()
    renderConProviders(<HorariosCompletos />)
    await screen.findByText('3228973 B')

    await usuario.click(screen.getAllByText('3228973 B')[0])
    await screen.findByRole('dialog', { name: 'Horario #7' })

    expect(screen.getByRole('link', { name: 'Ver horario por ficha →' })).toHaveAttribute('href', '/horarios/completos?perspectiva=ficha&idFicha=1&idHorario=7')
    expect(screen.getByRole('link', { name: 'Ver horario por instructor →' })).toHaveAttribute('href', '/horarios/completos?perspectiva=instructor&idInstructor=u1&idHorario=7')
    expect(screen.getByRole('link', { name: 'Ver horario por ambiente →' })).toHaveAttribute('href', '/horarios/completos?perspectiva=ambiente&idAmbiente=1&idHorario=7')
    expect(screen.getByText('Validación de cruces superada.')).toBeInTheDocument()
  })

  it('un horario publicado permite gestionarse desde su detalle', async () => {
    mockeaBase()
    const usuario = userEvent.setup()
    renderConProviders(<HorariosCompletos />)
    await usuario.click(await screen.findByRole('button', { name: 'Ver detalle del horario de la ficha 3228973 B' }))
    expect(screen.getByRole('button', { name: 'Retirar de publicación' })).toBeInTheDocument()
  })

  it('cierra el drawer con X y con Escape', async () => {
    mockeaBase()
    const usuario = userEvent.setup()
    renderConProviders(<HorariosCompletos />)
    await screen.findByText('3228973 B')

    await usuario.click(screen.getAllByText('3228973 B')[0])
    expect(await screen.findByRole('dialog', { name: 'Horario #7' })).toBeInTheDocument()

    await usuario.click(screen.getByRole('button', { name: 'Cerrar' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await usuario.click(screen.getAllByText('3228973 B')[0])
    await usuario.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await usuario.click(screen.getAllByText('3228973 B')[0])
    const drawer = await screen.findByRole('dialog', { name: 'Horario #7' })
    await usuario.click(drawer.parentElement!)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('reúne edición y publicación en la tarjeta central', async () => {
    mockeaBase()
    const usuario = userEvent.setup()
    renderConProviders(<HorariosCompletos />)
    await usuario.click(await screen.findByRole('button', { name: 'Ver detalle del horario de la ficha 3228973 B' }))
    expect(screen.getByRole('button', { name: 'Modificar bloque' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Retirar de publicación' })).toBeInTheDocument()
  })

  it('muestra la cuadrícula del bloque importado y sus acciones en la tarjeta', async () => {
    mockeaBase([{ ...HORARIO, horaInicio: '07:00:00', horaFin: '09:00:00', publicado: false }])
    const usuario = userEvent.setup()
    renderConProviders(<HorariosCompletos />)
    await usuario.click(await screen.findByRole('button', { name: 'Ver detalle del horario de la ficha 3228973 B' }))
    const tarjeta = screen.getByRole('dialog', { name: 'Horario #7' })
    expect(within(tarjeta).getByRole('region', { name: 'Ubicación en la semana' })).toBeInTheDocument()
    expect(within(tarjeta).getByRole('button', { name: 'Publicar bloque' })).toBeInTheDocument()
  })

  it('publica los tres borradores de Ana desde el panel donde selecciona al instructor', async () => {
    const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(true)
    apiPostMock.mockResolvedValueOnce({ publicados: 3, instructores: 1, fichas: 1 })
    const ana = { ...INSTRUCTOR, nombre: 'Ana Torres Prueba' }
    const periodoAna = { ...TRIMESTRE, idTrimestre: 2, nombre: 'Período de Ana', estado: 'planeado' as const }
    mockeaBase([
      { ...HORARIO, idHorario: 8, idTrimestre: 2, publicado: false, instructorNombre: ana.nombre },
      { ...HORARIO, idHorario: 9, idTrimestre: 2, horaInicio: '09:00:00', horaFin: '12:00:00', publicado: false, instructorNombre: ana.nombre },
      { ...HORARIO, idHorario: 10, idTrimestre: 2, horaInicio: '12:00:00', horaFin: '15:00:00', publicado: false, instructorNombre: ana.nombre },
      { ...OTRO_HORARIO, publicado: false },
    ], [ana], [TRIMESTRE, periodoAna])
    const usuario = userEvent.setup()
    renderConProviders(<HorariosCompletos />, ['/horarios/completos?perspectiva=instructor'])

    await usuario.selectOptions(await screen.findByLabelText('Seleccionar instructor'), ana.nombre)
    expect(await screen.findByText('3 bloques en el contexto actual')).toBeInTheDocument()
    const panel = screen.getByRole('group', { name: 'Publicar horario completo del instructor' })
    expect(within(panel).getByText('Publicar horario completo de Ana Torres Prueba')).toBeInTheDocument()
    expect(within(panel).getByText('Período: Período de Ana')).toBeInTheDocument()
    await usuario.click(within(panel).getByRole('button', { name: 'Publicar los 3 bloques en borrador' }))

    await waitFor(() => expect(apiPostMock).toHaveBeenCalledWith('/horarios/publicar-lote', {
      idTrimestre: 2, idInstructor: 'u1',
    }))
    expect(confirmar).toHaveBeenCalled()
    expect(await within(panel).findByRole('button', { name: 'Publicar los 0 bloques en borrador' })).toBeDisabled()
    await usuario.click(screen.getByRole('button', { name: 'Abrir bloque #8' }))
    expect(screen.getByRole('button', { name: 'Retirar de publicación' })).toBeInTheDocument()
    confirmar.mockRestore()
  })

  it('con ?id= en la URL, abre el drawer directo (deep link desde Calendario general)', async () => {
    mockeaBase()
    renderConProviders(<HorariosCompletos />, ['/horarios/completos?id=7'])

    expect(await screen.findByRole('dialog', { name: 'Horario #7' })).toBeInTheDocument()
  })

  it('muestra el error del backend si la carga falla', async () => {
    apiGetMock.mockImplementation((path: string) =>
      path === '/horarios/' ? Promise.reject(new Error('falló')) : Promise.reject(new Error('no mockeado')),
    )
    renderConProviders(<HorariosCompletos />)

    await waitFor(() => {
      expect(screen.getByText('No se pudo cargar el listado de horarios.')).toBeInTheDocument()
    })
  })

  it('advierte el catálogo fallido sin ocultar la tabla', async () => {
    mockeaBase()
    apiGetMock.mockImplementation((path: string) => {
      if (path === '/horarios/') return Promise.resolve([HORARIO])
      if (path === '/fichas/') return Promise.reject(new Error('falló fichas'))
      if (path === '/usuarios/') return Promise.resolve([INSTRUCTOR])
      if (path === '/ambientes') return Promise.resolve([AMBIENTE])
      if (path === '/sedes') return Promise.resolve([SEDE])
      if (path === '/trimestres/') return Promise.resolve([TRIMESTRE])
      if (path === '/dias-semana/') return Promise.resolve(DIAS)
      return Promise.reject(new Error('no mockeado'))
    })
    renderConProviders(<HorariosCompletos />)
    expect(await screen.findByText('3228973 B')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('no se pudieron cargar: fichas')
  })

  it('un horario creado por el Asistente (franja propia, no la institucional) sí aparece en el grid y con jornada correcta', async () => {
    // Regresión 2026-09-14: el grid del drawer y la columna Jornada de la
    // tabla solo reconocían las 2 franjas institucionales fijas
    // (06:15/09:00 para Mañana) por coincidencia EXACTA de hora --
    // cualquier horario creado por el Asistente de Programación (franjas
    // propias del generador CP-SAT: 07:00/09:00/11:00/...) se mostraba
    // "Sin definir" en Jornada y desaparecía por completo del grid
    // semanal, aunque la fila de la tabla sí lo mostrara.
    const horarioDelAsistente: Horario = { ...HORARIO, horaInicio: '07:00:00', horaFin: '09:00:00' }
    mockeaBase([horarioDelAsistente])
    const usuario = userEvent.setup()
    renderConProviders(<HorariosCompletos />)
    await screen.findByText('3228973 B')

    // Columna Jornada de la tabla: ya no "Sin definir".
    expect(screen.getAllByText('Mañana').length).toBeGreaterThan(0)
    expect(screen.queryByText('Sin definir')).not.toBeInTheDocument()

    // Grid del drawer expandido: el bloque sí aparece (antes se descartaba
    // en silencio -- "Gestión de inventarios" solo aparecería una vez, en
    // la tarjeta de detalle, si el grid lo hubiera perdido).
    await usuario.click(screen.getAllByText('3228973 B')[0])
    const drawer = await screen.findByRole('dialog', { name: 'Horario #7' })
    expect(within(drawer).getByText(/CPL18 · Gestión de inventarios/)).toBeInTheDocument()
  })
})
