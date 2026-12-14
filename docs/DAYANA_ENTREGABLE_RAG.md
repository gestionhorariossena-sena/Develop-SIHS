# Entregable de Dayana: recuperación, fuentes y abstención del asistente SIHS

**Fecha:** 6 de diciembre de 2026. **Base del análisis:** copia aislada de la rama `feature/asistente-rag`, commit `bd0a43c`, en `/tmp/sihs-rag-nicol`. Esta entrega estudia y prueba las funciones de esa copia. Las preguntas y registros de la demostración son datos simulados; no se consultó el índice real ni se comprobó el recorrido HTTP con PostgreSQL, pgvector y proveedores activos.

## Qué se hizo

Se siguió el recorrido desde la pregunta hasta la pantalla, se prepararon **tres preguntas semánticas con fuente esperada** y **dos casos sin evidencia**, y se creó [test_demostracion_dayana_rag.py](../backend/tests/test_demostracion_dayana_rag.py) para comprobar con las funciones reales los filtros de recuperación, la abstención y las citas. También se verificó que una cita inventada no se presente como respuesta.

## Cómo funciona la recuperación

1. `POST /api/v1/asistente-rag/buscar` y `/preguntar`, en `backend/app/api/v1/asistente_rag.py`, requieren `require_lectura_catalogo`: acceso de Administrador o Coordinador. `/buscar` entrega coincidencias; `/preguntar` decide la ruta de respuesta. Con la conexión de consultas estructuradas activa, primero pide al chat un plan; la búsqueda semántica se usa si el plan devuelve `no_soportado` (`plan is None`). Sin esa conexión, se prueban primero relaciones explícitas y después la búsqueda semántica o textual.
2. `buscar_catalogos` pide un vector para la pregunta. Comprueba nombre del modelo, dimensión y cantidad de vectores. La consulta de `rag_documentos` filtra por el mismo modelo y dimensión y solo admite las siete tablas de `FUENTES`.
3. PostgreSQL ordena por `embedding <=> vector`, **distancia coseno**; el código expresa la similitud como `1 - distancia`. Pide hasta tres veces el límite final (por defecto, 24 candidatos para entregar hasta 8), porque puede descartar registros después. Omite similitudes menores de **0,35**; ese número es un filtro de pertinencia, no una garantía de verdad.
4. Por cada candidato aceptable, vuelve a leer su fila en la tabla fuente. Si ya no existe, o si el SHA-256 del texto actual difiere de `contenido_hash`, lo descarta. Así no entrega una copia del índice que sabe obsoleta. El texto que llega a la respuesta es el `contenido` indexado, pero solo tras comprobar que su hash coincide con el texto vigente.
5. `responder_con_fuentes` numera las fuentes desde `[1]`, envía pregunta y registros al chat y exige JSON con `respuesta` y `fuentes`. Valida que cada número exista y que las citas `[n]` del texto coincidan con la lista declarada. Si no hay fuentes, devuelve “No encontré información suficiente en los catálogos para responder.” **sin llamar al chat**. Si el chat devuelve JSON inválido o citas inconsistentes, oculta ese texto y muestra solo los registros para revisión. Si el chat declara fuentes vacías, también se abstiene.

El control de citas comprueba **existencia y concordancia de números**, no demuestra que cada afirmación esté sustentada por el contenido. La instrucción al chat pide no inferir relaciones entre registros, pero la similitud vectorial tampoco prueba una FK. Preguntas como “¿qué resultado pertenece a esta competencia?” requieren consulta de relación explícita; una coincidencia semántica por sí sola no la responde.

## Tres preguntas semánticas propuestas

Las fuentes indicadas son **esperadas si existen y están indexadas**; el orden y el puntaje dependen del modelo, de los demás registros y de la pregunta. Los IDs `11`, `12` y `13` de la prueba son ficticios y sirven para verificar el contrato, no representan IDs confirmados de SIHS.

| Pregunta | Fuente esperada y dato que puede sostener | Respuesta admisible si se recupera ese registro |
|---|---|---|
| “¿Qué competencias tratan de construir software?” | `competencias_formacion`, código y descripción de una competencia como `DEMO-COMP-01 | Construir componentes de software`. | “Encontré una competencia sobre construcción de componentes de software [1].” |
| “¿Qué programa enseña desarrollo de software?” | `programas`, código, nombre y nivel, por ejemplo `DEMO-ADSO | Análisis y Desarrollo de Software | Tecnólogo`. | “El catálogo contiene el programa Análisis y Desarrollo de Software, de nivel Tecnólogo [1].” La fuente muestra el programa; no prueba por sí sola su contenido curricular detallado. |
| “¿Qué resultado trata sobre pruebas de software?” | `resultados_aprendizaje`, código y descripción de un resultado como `DEMO-RA-01 | Realizar pruebas de software`. | “Encontré un resultado sobre pruebas de software [1].” |

Para probarlas sobre una instalación real: confirmar que la migración de `rag_documentos` está aplicada, que los tres registros existen, ejecutar la indexación con el mismo modelo de embeddings usado por la búsqueda, autenticarse como Coordinador o Administrador, y enviar cada pregunta a `/buscar` y `/preguntar`. Registrar tabla, ID, similitud, texto y citas. Si el plan estructurado resuelve una pregunta por otra ruta, usar `/buscar` para observar la recuperación semántica de manera directa. La prueba local adjunta fija las coincidencias y comprueba la lógica posterior; **no mide la calidad semántica del modelo**.

## Dos casos sin evidencia

| Caso | Qué ocurre en la búsqueda | Qué debe recibir la persona |
|---|---|---|
| Pregunta de tema ausente, por ejemplo “¿Qué programa enseña astronomía?”, con todos los candidatos debajo de 0,35. | `buscar_catalogos` devuelve `[]`; no consulta filas fuente para esos candidatos. | `/preguntar` devuelve “No encontré información suficiente en los catálogos para responder.” y `resultados: []`. El chat no se llama. |
| El índice conserva una competencia que fue modificada después de indexar. | El candidato puede tener similitud alta, pero el texto de la tabla fuente produce otro hash; se descarta. | La misma abstención y ninguna fuente, si no quedan otros candidatos válidos. Hay que reindexar la tabla afectada para recuperar esa información. |

Una fila eliminada también se descarta. Si el proveedor de embeddings falla, la API devuelve un error de disponibilidad; eso es distinto de “no hay evidencia”. Si el chat falla por cuota, timeout o conexión en la ruta con plan estructurado y embeddings, la API puede mostrar fuentes sin respuesta generada mediante `_fuentes_sin_chat`.

## Qué muestra la interfaz

`frontend/src/components/AsistenteConsulta.tsx` envía la pregunta a `/asistente-rag/preguntar` y muestra el texto de `respuesta`. Cuando `resultados` tiene elementos, aparece un panel desplegable **“Fuentes (N)”**; cada entrada enseña `contenido` y `[referencia] tabla, registro ID`. En una respuesta con `[1]`, la persona puede abrir ese panel y localizar el registro 1. Una abstención con `resultados: []` muestra solo el mensaje de falta de información y **no** muestra panel de fuentes. Una respuesta del chat con cita inválida no se enseña: aparece “Encontré estos registros relacionados. Revisa las fuentes para comprobar si responden tu pregunta.” y el panel con registros. La UI no muestra el puntaje de similitud, aunque `/buscar` sí lo devuelve. Los errores HTTP se presentan como “No pude enviar tu mensaje. Revisa la conexión e inténtalo de nuevo.”

## Cómo se verificó

El archivo de prueba importa `buscar_catalogos` y `responder_con_fuentes` de la rama revisada. Simula el proveedor de embeddings, el chat y las respuestas de SQLAlchemy para aislar la decisión del código. Comprueba que se use la distancia coseno y se filtren modelo y dimensión; que cada una de las tres preguntas termine con fuente `[1]`; que una similitud `0,34` se descarte; que un hash obsoleto se descarte; que ninguno de los dos casos sin evidencia llame al chat; y que una cita `[2]` inexistente no llegue como respuesta.

**Ejecución realizada:** se copió el módulo `app` de la rama aislada y la prueba a un directorio temporal del contenedor de backend, y se ejecutó `python -m pytest test_demostracion_dayana_rag.py -q`: **6 passed in 0.89s**. No se modificó la base de datos. La prueba integrada con HTTP, autenticación, pgvector y proveedores reales sigue siendo necesaria para afirmar que las tres preguntas encuentran esas fuentes en un entorno concreto.

## Archivos consultados

- `backend/app/ai/rag_search.py`: distancia, umbral, verificación de fila y hash.
- `backend/app/ai/rag_answer.py`: abstención, JSON y citas.
- `backend/app/api/v1/asistente_rag.py`: rutas `/buscar` y `/preguntar`, permisos y errores.
- `backend/app/ai/rag_index.py`: tablas y campos autorizados por `FUENTES`.
- `frontend/src/components/AsistenteConsulta.tsx`: presentación de respuesta y fuentes.

## Explicación breve para presentar

“El asistente convierte la pregunta en un vector y busca documentos cercanos por distancia coseno. Solo acepta documentos del mismo modelo y dimensión, con similitud mínima de 0,35. Después comprueba que cada fila siga existiendo y conserve el mismo texto. Con esas fuentes, el chat redacta una respuesta y debe citar números válidos. Si no hay evidencia, se abstiene sin llamar al chat; si inventa una cita, se oculta su respuesta y se muestran los registros para revisión. Preparé tres preguntas con fuentes esperadas y probé dos casos sin evidencia con las funciones reales. La búsqueda completa con datos y proveedores de un entorno desplegado queda por validar.”
