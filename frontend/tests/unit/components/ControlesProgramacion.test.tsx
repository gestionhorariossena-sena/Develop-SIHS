import { describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { FormField } from '../../../src/components/FormField'
import { PanelBloques } from '../../../src/components/horario/PanelBloques'
import { Presentacion } from '../../../src/pages/Presentacion'
import { renderConProviders } from '../../helpers/renderConProviders'

describe('Controles de formulario y programación', () => {
  it('permite mostrar y ocultar la contraseña sin alterar su valor', async () => {
    const usuario = userEvent.setup()
    render(<FormField label="Contraseña" id="clave" type="password" defaultValue="clave-de-prueba" />)
    const campo = screen.getByLabelText('Contraseña', { exact: true })
    expect(campo).toHaveAttribute('type', 'password')
    await usuario.click(screen.getByRole('button', { name: 'Mostrar contraseña' }))
    expect(campo).toHaveAttribute('type', 'text')
    expect(campo).toHaveValue('clave-de-prueba')
    await usuario.click(screen.getByRole('button', { name: 'Ocultar contraseña' }))
    expect(campo).toHaveAttribute('type', 'password')
  })

  it('activa, edita y elimina un bloque únicamente después de confirmar', async () => {
    const usuario = userEvent.setup()
    const onActivar = vi.fn(), onNuevo = vi.fn(), onEditar = vi.fn(), onEliminar = vi.fn()
    render(<PanelBloques bloques={[{ id: 'b1', tematica: 'Algoritmos', instructor: 'Instructor demo', ficha: '100', ambiente: 'Sala 1' }]} bloqueActivoId={null} onActivar={onActivar} onNuevo={onNuevo} onEditar={onEditar} onEliminar={onEliminar} />)
    await usuario.click(screen.getByRole('button', { name: '+ Nuevo' }))
    expect(onNuevo).toHaveBeenCalledOnce()
    await usuario.click(screen.getByRole('button', { name: /Algoritmos/, pressed: false }))
    expect(onActivar).toHaveBeenCalledExactlyOnceWith('b1')
    await usuario.click(screen.getByRole('button', { name: 'Editar Algoritmos' }))
    expect(onEditar).toHaveBeenCalledExactlyOnceWith('b1')
    await usuario.click(screen.getByRole('button', { name: 'Eliminar Algoritmos' }))
    expect(onEliminar).not.toHaveBeenCalled()
    await usuario.click(screen.getByRole('button', { name: 'Cancelar eliminar Algoritmos' }))
    expect(onEliminar).not.toHaveBeenCalled()
    await usuario.click(screen.getByRole('button', { name: 'Eliminar Algoritmos' }))
    await usuario.click(screen.getByRole('button', { name: 'Confirmar eliminar Algoritmos' }))
    expect(onEliminar).toHaveBeenCalledExactlyOnceWith('b1')
  })

  it('la página pública ofrece acceso, registro y las cuatro funciones anunciadas', () => {
    renderConProviders(<Presentacion />)
    expect(screen.getByRole('heading', { name: 'Horarios de formación del CGMLTI' })).toBeInTheDocument()
    expect(within(screen.getByRole('navigation', { name: 'Acceso' })).getByRole('link', { name: 'Iniciar sesión' })).toHaveAttribute('href', '/login')
    expect(screen.getByRole('link', { name: 'Registrarse' })).toHaveAttribute('href', '/registro')
    for (const nombre of ['Crear horarios', 'Revisar conflictos', 'Consultar la programación', 'Ver mi horario']) {
      expect(screen.getByRole('heading', { name: nombre })).toBeInTheDocument()
    }
    expect(screen.getByText('Lunes')).toBeInTheDocument()
    expect(screen.getByText('Miércoles')).toBeInTheDocument()
  })
})
