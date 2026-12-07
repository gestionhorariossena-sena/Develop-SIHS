# Asistente de consultas SIHS

**Estado: implementación parcial, habilitada en demo local.** Revisión: 2026-11-30. El [contrato y los casos de aceptación](01-contrato-casos-aceptacion.md) conservan el inventario y ejemplos anteriores: sus referencias a RAG y vectores no establecen requisitos para la nueva dirección.

## Objetivo

Responder preguntas variadas en lenguaje natural con datos actuales y autorizados de SIHS y referencias comprobables. El backend controla la consulta; el modelo no recibe credenciales ni acceso directo a la base. El alcance actual integra búsqueda vectorial mediante embeddings intercambiables, además de SQL y búsqueda por palabras. Una réplica local es opcional. La exactitud depende también de los datos, las relaciones y las reglas de negocio.

## Flujo propuesto

```mermaid
flowchart LR
    U[Usuario] --> B[Backend: identidad y permisos]
    B --> G[Glosario autorizado]
    G --> M[IA propone plan estructurado]
    M --> V[Validación y compilación]
    V --> D[(Supabase: solo lectura)]
    D --> E[Resultados y procedencia]
    E --> R[Respuesta con fuentes]
    R --> U
```

1. Autenticar a la persona y determinar sus permisos desde una fuente confiable.
2. Entregar al modelo un glosario y capacidades ajustados a su acceso. La IA propone un plan estructurado; no ejecuta SQL ni recibe la conexión.
3. Validar el plan y compilar SQL parametrizado según una gramática autorizada: objetos, columnas, filtros, relaciones, funciones, agregaciones y ordenación. Rechazar cualquier operación no reconocida. El SQL libre generado por el modelo no forma parte de esta propuesta.
4. Usar una identidad de base de mínimos privilegios, no propietaria y sin `BYPASSRLS`, y aplicar de manera verificable el contexto del usuario y las políticas de fila. No confiar en filtros proporcionados por el modelo. Revisar también los permisos de vistas y funciones.
5. Limitar tiempo, concurrencia y tamaño de los resultados. No truncar inadvertidamente conteos o agregaciones; informar cuando un listado esté incompleto.
6. Conservar procedencia, filtros, fecha de consulta y estado de datos. Calcular valores en PostgreSQL o código determinista. Enviar al modelo solo la evidencia necesaria y mostrar referencias o indicar ambigüedad, falta de acceso o evidencia insuficiente.

Un prompt, una transacción de solo lectura o comprobar la palabra SELECT no constituyen una barrera suficiente. La validación estructural, los privilegios y la autorización por fila son capas independientes. La pregunta y los datos recuperados son información, no instrucciones.

## Glosario y reglas de negocio

Mantener un catálogo versionado con entidades, campos, identificadores, relaciones válidas, términos de usuario y permisos. Debe definir y verificar, entre otros: ficha y currículo; horarios, días y estados publicado/activo; cálculo de duración sin duplicados; trimestre vigente y tratamiento de varios o ninguno; disponibilidad y cruces; acceso por rol y pertenencia a asistencia y comunicaciones. Si una regla o relación no está definida, pedir precisión o indicar que no se puede responder.

## Estado actual comprobado

- Existe la pantalla `frontend/src/pages/BusquedaAcademica.tsx` y el endpoint `backend/app/api/v1/asistente_rag.py`, hoy limitados a administrador y coordinador.
- Hay búsqueda por palabras en seis catálogos, respuestas con referencias y consultas de algunas relaciones curriculares con código en `backend/app/ai/rag_relaciones.py`.
- `backend/app/ai/consultas_estructuradas.py` implementa un glosario inicial, plan validado, relaciones explícitas y compilación parametrizada. La demo usa una conexión separada, con un rol limitado y políticas de lectura para gestión. El modo estructurado solo se activa cuando `AI_CONSULTAS_DATABASE_URL` está configurada; de otro modo permanece el flujo anterior.
- El plan inicial cubre programas, competencias, resultados, fichas, trimestres, horarios e instructores, con listas, filtros y conteos de una entidad. Los horarios contabilizados son bloques activos, publicados o no; los instructores contabilizados incluyen activos e inactivos salvo que se filtre el estado. No cubre disponibilidad, asignaciones de instructor, agrupaciones ni contexto individual. No se debe ampliar su acceso a otros roles sin diseñar y probar autorización por persona.
- Una migración define el rol de grupo y políticas: `supabase/migrations/20261130210538_asistente_consultas_lectura.sql`. En la demo local se aplicó para pruebas; falta revisar y aplicar en otros entornos, crear un rol de conexión y configurar su secreto. No se ha habilitado en producción.
- `supabase/migrations/20261130212327_asistente_horarios_instructores.sql` amplía el rol a campos de horarios y una vista interna de instructores. La vista ejecuta con privilegios de su propietario y expone deliberadamente solo identificador, nombre y estado a gestión; no concede acceso directo a usuarios ni a sus otras columnas. Revisar su propiedad y alcance antes de producción.
- Se verificaron una consulta autenticada HTTP en demo y rechazos de roles inseguros en PostgreSQL aislado. Esto no demuestra la exactitud para todas las preguntas ni valida el despliegue de producción. El icono de chat aparece en las vistas con `AppShell`; otros roles ven que el acceso aún no está disponible. En gestión, el chat permite conversar y conserva los turnos en memoria mientras la sesión siga abierta; las respuestas generales se identifican como no consultadas en la base.
- Los casos del contrato son inventario y objetivos de prueba; no prueban que todas las preguntas estén implementadas.

## Trabajo pendiente

1. Completar glosario, reglas temporales y matriz de permisos por rol y pertenencia; ampliar el compilador después de definir y probar los cálculos.
2. Revisar la migración y configurar en cada entorno una identidad de conexión con membresía del rol de lectura y una contraseña propia. `AI_CONSULTAS_DATABASE_URL` debe apuntar al mismo proyecto que `DATABASE_URL`. No habilitar otros roles con la política de gestión existente.
3. Diseñar y verificar el contexto de usuario y RLS para datos por persona antes de habilitar el asistente a instructores o aprendices.
4. Completar orquestación, abstención, fuentes, límites y registros sin secretos.
5. Probar resultados conocidos, cálculos, accesos entre usuarios, inyección en datos, planes maliciosos, agregaciones, truncamiento, falta de datos y errores; validar en demo local antes de producción.
6. Preparar despliegue y secretos. `127.0.0.1` de FreeLLMAPI solo sirve para procesos que compartan ese entorno de red: elegir instancia protegida accesible desde el backend o proveedor remoto.

El asistente no crea ni modifica horarios. Una réplica sincronizada solo se considerará ante una necesidad concreta y con diseño de permisos, retrasos y operación.

## Integración vectorial en curso — 2026-12-01

El alcance actualizado incluye embeddings y chat independientes. FreeLLMAPI será el proveedor inicial del chat; el adaptador `ollama` permite usar BGE-M3 para embeddings con `AI_EMBEDDINGS_BASE_URL`, `AI_EMBEDDINGS_MODEL=bge-m3` y `AI_EMBEDDINGS_DIMENSIONS=1024`. Se añadió `actividades_aprendizaje` a las fuentes. Con consultas estructuradas activas, las preguntas clasificadas como no soportadas recurren a la búsqueda vectorial si está configurada. Se conservan los permisos de gestión y el uso de SQL parametrizado.

En la demo local se descargó BGE-M3 con Ollama, se generaron embeddings de 1024 dimensiones y se indexaron 8 registros de 7 fuentes. Los puentes locales de sockets permiten al backend en Docker llegar a Ollama y FreeLLMAPI sin abrir esos servicios a la red. El chat funciona para mensajes cortos, pero las pruebas de consultas completas encontraron cuota agotada o timeout del proveedor; falta una demostración completa con el proveedor disponible. Cambiar de modelo de embeddings requiere reindexar y comprobar la dimensión; cambiar de chat no requiere reindexar. La versión usada del modelo y su preprocesamiento deben ser coherentes entre documentos y preguntas.

Para iniciar esta configuración en la demo: `DEMO_AI_LOCAL=1 make demo-up` (requiere Ollama activo, `ollama pull bge-m3`, FreeLLMAPI activo en el puerto local 3001 y `socat`). El comando crea puentes locales y habilita únicamente la configuración de demo. Después de cambiar los catálogos, actualizar con `docker exec -i sihs-demo-backend-1 python - < backend/scripts/indexar_rag.py`. El modelo de chat se puede seleccionar con `DEMO_FREELLMAPI_CHAT_MODEL`; por defecto se usa `qwen3.5-9b`. No registrar contraseñas ni tokens en documentación o salidas.

Si el proveedor de chat agota cuota, no conecta o excede el tiempo de espera durante la planificación o la respuesta RAG, la demo muestra registros relacionados con referencias e indica que no generó una respuesta. El 2026-12-01 se verificó este recorrido HTTP autenticado con datos reales; queda pendiente verificar una respuesta generada completa cuando el proveedor tenga cuota.
