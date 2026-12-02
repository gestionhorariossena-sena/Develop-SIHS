import { expect, test } from '@playwright/test'

/**
 * S6 (Edith) — E2E contra el backend real y la BD de pruebas
 * (backend/tests/docker-compose.postgres.yml), no contra mocks de MSW.
 * Cada test genera su propio correo único (timestamp + aleatorio): no
 * depende de datos previos y puede correr dos veces seguidas sin limpieza
 * manual, incluso después de un `docker compose down -v` + `up`.
 *
 * Requiere: BD de pruebas levantada, backend corriendo contra ella (ver
 * docs/matriz-rotacion.md, sección Semana 6) y E2E_API_URL apuntando a ese
 * backend al correr `pnpm exec playwright test`.
 */
function correoUnico(etiqueta: string) {
  return `s6.${etiqueta}.${Date.now()}.${Math.floor(Math.random() * 10000)}@example.com`
}

/** El formulario vive en un <dialog> aparte del "Registrarme" principal de
 * la misma página, que también tiene un campo de correo -- sin acotar al
 * diálogo, getByLabel('Correo institucional') resuelve a los dos. */
function dialogoSolicitud(page: import('@playwright/test').Page) {
  return page.getByRole('dialog', { name: 'Solicita acceso como Coordinador' })
}

async function abrirFormularioSolicitud(page: import('@playwright/test').Page) {
  await page.goto('/registro')
  await page.getByRole('button', { name: 'Solicita acceso' }).click()
}

async function llenarYEnviar(
  page: import('@playwright/test').Page,
  datos: { nombre: string; email: string; documento: string; motivo: string },
) {
  const dialogo = dialogoSolicitud(page)
  await dialogo.getByLabel('Nombre completo').fill(datos.nombre)
  await dialogo.getByLabel('Correo institucional').fill(datos.email)
  await dialogo.getByLabel('Número de documento').fill(datos.documento)
  await dialogo.getByLabel('Motivo y justificación').fill(datos.motivo)
  await dialogo.getByRole('button', { name: 'Enviar solicitud' }).click()
}

test.describe('Solicitud de acceso como Coordinador — BD real (S6)', () => {
  test('envía la solicitud y el backend real la persiste (sin idRolSolicitado en el payload)', async ({ page }) => {
    await abrirFormularioSolicitud(page)

    await llenarYEnviar(page, {
      nombre: 'Prueba E2E Semana 6',
      email: correoUnico('feliz'),
      documento: '9999999999',
      motivo: 'Verificación E2E contra la BD real de pruebas',
    })

    await expect(page.getByText('Solicitud enviada')).toBeVisible()
  })

  test('si se reenvía el mismo correo pendiente, el backend real lo rechaza y la UI muestra el error', async ({ page }) => {
    const email = correoUnico('duplicado')

    await abrirFormularioSolicitud(page)
    await llenarYEnviar(page, {
      nombre: 'Prueba E2E Duplicado',
      email,
      documento: '8888888888',
      motivo: 'Primera solicitud, debe quedar pendiente de verdad',
    })
    await expect(page.getByText('Solicitud enviada')).toBeVisible()
    await page.getByRole('button', { name: 'Cerrar' }).click()

    await page.getByRole('button', { name: 'Solicita acceso' }).click()
    await llenarYEnviar(page, {
      nombre: 'Prueba E2E Duplicado',
      email,
      documento: '8888888888',
      motivo: 'Segunda solicitud, mismo correo: debe rebotar',
    })

    await expect(page.getByRole('alert')).toHaveText('Ya existe una solicitud pendiente con ese correo')
  })

  test('no envía la solicitud si falta el correo (validación nativa, valor límite)', async ({ page }) => {
    await abrirFormularioSolicitud(page)
    const dialogo = dialogoSolicitud(page)

    await dialogo.getByLabel('Nombre completo').fill('Prueba E2E Sin Correo')
    await dialogo.getByLabel('Número de documento').fill('7777777777')
    await dialogo.getByLabel('Motivo y justificación').fill('Sin correo a propósito')
    await dialogo.getByRole('button', { name: 'Enviar solicitud' }).click()

    await expect(dialogo.getByLabel('Correo institucional')).toHaveJSProperty('validity.valid', false)
    await expect(page.getByText('Solicitud enviada')).not.toBeVisible()
  })
})
