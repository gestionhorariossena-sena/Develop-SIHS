# Guía de marca web — TIMIX (SENA CGMLTI)

La versión web usa como referencia la identidad de [sena.edu.co](https://www.sena.edu.co/). El azul institucional organiza la navegación, el verde identifica las acciones y las superficies neutras dan prioridad a horarios, fichas y ambientes. La portada pública muestra el logo TIMIX en 3D. El inicio de cada rol usa una imagen de formación para identificar el contexto de trabajo.

El emblema del SENA se usa en el SVG naranja proporcionado, `frontend/src/assets/logo-sena.svg`. La marca TIMIX aparece junto al emblema y la navegación autenticada identifica la sede CGMLTI Calle 52.

## Color

Los tokens de Tailwind v4 se definen en `frontend/src/index.css`. Los temas claro y oscuro comparten el azul de navegación y ajustan los valores de las superficies y el texto.

| Token | Claro | Oscuro | Uso |
|---|---|---|---|
| `institutional` | `#00324d` | `#00324d` | Cabecera y superficies institucionales |
| `institutional-accent` | `#39a900` | `#39a900` | Verde SENA sobre fondos institucionales, con texto oscuro si se usa de fondo |
| `institutional-muted` | `#c2d7e4` | `#c2d7e4` | Texto secundario sobre azul institucional |
| `institutional-focus` | `#a9e678` | `#a9e678` | Foco y subrayado activo sobre azul institucional |
| `surface` | `#f5f7f8` | `#121f2a` | Fondo de página |
| `surface-container-lowest` | `#ffffff` | `#192b39` | Paneles y desplegables |
| `surface-container-low` | `#f0f3f5` | `#1d3040` | Fondos alternos e interacción de filas |
| `outline-variant` | `#d6dfe4` | `#314859` | Divisores y bordes de paneles |
| `on-surface` | `#172631` | `#f0f5f8` | Texto principal |
| `on-surface-variant` | `#485e6d` | `#b7c8d4` | Texto secundario e iconos neutros |
| `primary` / `on-primary` | `#2d680e` / `#ffffff` | `#a9d58d` / `#172e0d` | Acciones y texto sobre el botón principal |

Usa `primary-container` y `on-primary-container` para resaltar estados activos sobre superficies neutras. Usa `tertiary-container` y `on-tertiary-container` para advertencias, y `error-container` y `on-error-container` para errores y prioridad alta. Las clases `sena-*` y `slate-*` mantienen la compatibilidad con las pantallas que aún las usan.

## Color por jornada y grid de horario (sin cambios de esta versión)

Esto sigue igual que en la v1 — es una regla de accesibilidad específica del
grid de horarios, no de la marca general:

| Jornada | Clase de celda | Barra de encabezado |
|---|---|---|
| Mañana | `#ddeee2` / `#d0e6d6` | `bg-slate-900` |
| Tarde | `#f7e9d8` / `#f1ddc6` | `bg-slate-900` |
| Noche | `#e4e9e1` / `#d6dcd3` | `bg-slate-900` |

El texto del grid (`GridHorario.tsx`, `CeldaHorario.tsx`) es **siempre
`text-slate-900` (negro), sin variante `dark:`**, y las celdas vacías son
**siempre** los tonos claros de la tabla, también sin `dark:`. Motivo (no
tocar sin releer esto): antes el texto era claro pensado para fondo oscuro,
pero la celda no tenía `dark:bg-*`, así que en modo oscuro quedaba texto
claro sobre fondo claro, casi ilegible. La solución fue fijar fondo saturado
+ texto negro fijo en los dos temas, no dos paletas. Si se toca este grid al
reskinearlo: no agregar `dark:text-*` claro dentro de estas celdas, y no
agregar `dark:bg-*` oscuro sin también pasar el texto a blanco.

## Tipografía e iconos

Hanken Grotesk se aplica a encabezados y Geist a formularios, tablas y texto de lectura. Usa `text-2xl` o `text-3xl` para títulos según el espacio, `text-lg` para encabezados de sección y `text-sm` para filas y controles frecuentes. Conserva las mayúsculas y minúsculas normales de las etiquetas.

Material Symbols Outlined se carga como WOFF2 local desde `frontend/src/assets`. Su licencia se sirve desde `frontend/public/material-symbols-LICENSE.txt`. Usa `material-symbols-outlined text-xl` para controles de cabecera y `text-base` para iconos pequeños. Agrega `aria-hidden="true"` al icono y da nombre accesible al botón que lo contiene.

## Navegación y componentes

- Envuelve las pantallas autenticadas en `AppShell`. La cabecera fija reserva 64 px y la navegación secundaria de aprendizaje añade 48 px. Los grupos pasan al menú compacto por debajo de `xl`. En pantallas menores a `md`, el selector de tema se encuentra en ese menú.
- El estado activo usa subrayado verde y un fondo azul más claro en la cabecera. En menús y pestañas secundarias usa el contenedor verde. Mantén el foco visible en enlaces y botones.
- Usa bordes de un píxel, divisores y esquinas discretas en paneles y controles. En tareas y notificaciones, los separadores marcan las filas y el texto explicita los estados que requieren atención.
- Usa `AuthLayout` para inicio de sesión, registro y recuperación. La ruta pública `/` tiene su propia cabecera y enlaza con el acceso y el registro.

La revisión visual aplicó [Unslop, de Damir Sokolovsky](https://heydamir.design/unslop) e [Impeccable](https://github.com/pbakaus/impeccable).

## Contenido de vitrina pendiente de conectar

El rediseño 2026-09-06 priorizó fidelidad visual completa a los mockups de
Stitch por pedido explícito del usuario, incluso donde el backend todavía no
tiene el dato real detrás. Esos casos quedaron como **contenido estático
hardcodeado**, cada uno marcado en el código con el comentario `// Contenido
de mockup (Stitch) — pendiente de conectar a un dato real del backend`
(buscar ese texto literal encuentra los 16 casos actuales). Ningún control
sobre ese contenido finge funcionar — si implicaba una acción, quedó
`disabled` con `title="Aún no implementado en el backend"`.

Ver `backend/OBJETIVO_Y_SERVICIOS_FALTANTES.md` → sección "Contenido de
vitrina del frontend" para el detalle de qué haría falta en el backend para
reemplazar cada uno por un dato real.

## Cómo usar esta guía

1. Antes de tocar una pantalla, revisar esta guía para tokens de color,
   tipografía y componentes — no reinventar una paleta o escala de texto
   distinta.
2. Si es una pantalla autenticada, envolverla en `<AppShell>` en vez de
   recrear navbar/header.
3. Si el brief cambia otra vez (nuevo color de marca, nueva fuente, etc.),
   actualizar este archivo en el mismo commit que el cambio de código.
