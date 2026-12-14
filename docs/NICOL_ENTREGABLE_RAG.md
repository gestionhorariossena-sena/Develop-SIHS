# Entregable de Nicol: indexación y embeddings del asistente SIHS

**Base revisada:** `feature/asistente-rag`, commit `10c7568` del repositorio Develop-SIHS. Esta entrega explica y prueba el código de esa rama. La base de demo que está activa en este equipo aún no tiene `sihs_private.rag_documentos`; por tanto, las demostraciones de abajo son pruebas aisladas de la función real, no una ejecución integrada con PostgreSQL y Ollama.

## Qué me corresponde hacer y para qué sirve

Mi tarea es explicar cómo los catálogos de SIHS se convierten en documentos buscables por significado y cómo se mantienen actualizados. Esto permite que el asistente encuentre, por ejemplo, una competencia relacionada con una pregunta aunque la persona no use exactamente las mismas palabras del catálogo. Un embedding es una lista de números que representa el texto; PostgreSQL con `pgvector` compara esos números para encontrar textos parecidos.

Debo entregar: **(1)** el flujo de carga, **(2)** una propuesta de cuándo reindexar y **(3)** una demostración de un cambio y una eliminación. El índice es una copia derivada para búsqueda; los datos oficiales siguen en las tablas fuente. Encontrar textos parecidos tampoco demuestra una relación curricular: esa relación se comprueba con claves foráneas.

## Flujo de carga

```mermaid
flowchart TB
    A["1. Iniciar indexar_rag.py"] --> B["2. Elegir la fuente y leer sus filas y el índice"]
    B --> C{"¿La dimensión guardada es compatible?"}
    C -- No --> X["Detener y deshacer cambios de esta fuente"]
    C -- Sí --> D["3. Por cada fila: unir campos y calcular SHA-256"]
    D --> E{"¿El hash es igual al guardado?"}
    E -- Sí --> F["Conservar el vector existente"]
    E -- No o es nueva --> G["Añadir el texto a pendientes"]
    F --> H["4. Al terminar de revisar todas las filas"]
    G --> H
    H --> I{"¿Hay textos pendientes?"}
    I -- Sí --> J["Pedir embeddings en lotes de hasta 32"]
    J --> K{"¿Modelo, dimensión y cantidad son correctos?"}
    K -- No --> X
    K -- Sí --> L["Insertar o actualizar en rag_documentos"]
    I -- No --> M["5. Limpiar entradas cuyo origen desapareció o quedó vacío"]
    L --> M
    M --> N["6. Confirmar cambios de esta fuente"]

    classDef start fill:#dbeafe,stroke:#2563eb,color:#111827;
    classDef check fill:#fef3c7,stroke:#d97706,color:#111827;
    classDef action fill:#dcfce7,stroke:#16a34a,color:#111827;
    classDef error fill:#fee2e2,stroke:#dc2626,color:#111827;
    class A,B start;
    class C,E,I,K check;
    class F,G,H,J,L,M,N action;
    class X error;
```

Las siete fuentes son `programas`, `competencias_formacion`, `resultados_aprendizaje`, `actividades_aprendizaje`, `especialidades`, `ambientes` y `sedes`. Solo se indexan los campos permitidos por `FUENTES` en `backend/app/ai/rag_index.py`: código, nombre, descripción, nivel, tipo o datos de sala y sede según la tabla. No entran datos personales. El texto no incluye las claves foráneas.

El índice guarda `tabla_origen`, `id_origen`, `contenido`, `contenido_hash`, `modelo`, `dimension`, `embedding` e `indexado_en`. Su clave primaria es `(tabla_origen, id_origen, modelo)`. Un hash igual evita volver a llamar al proveedor de embeddings; un hash distinto genera un vector nuevo y hace `UPSERT`. Si la dimensión ya guardada difiere de la configurada para ese nombre de modelo, la función se detiene. El script confirma o revierte **por fuente**, de modo que una fuente anterior puede haber quedado confirmada si falla una posterior.

En la demo documentada se usa Ollama con `bge-m3` y **1024 dimensiones**. El adaptador `ollama_embeddings.py` llama a `/api/embed` con `truncate: false` y valida que la respuesta tenga un vector finito de la dimensión esperada por cada texto. Ese modelo y el preprocesamiento deben coincidir también al vectorizar la pregunta.

## Cuándo reindexar: propuesta operativa

1. **Al inicio de una instalación o después de cargar datos:** aplicar primero la migración que crea `sihs_private.rag_documentos`, configurar el proveedor y ejecutar el script para las siete fuentes.
2. **Después de cambios confirmados en cualquiera de las siete tablas:** ejecutar `python -m scripts.indexar_rag NOMBRE_FUENTE` en el entorno del backend. Agrupar varias ediciones de la misma fuente en una sola ejecución. Hoy este paso es manual; debe incorporarse al flujo de importación o administración que modifica esos catálogos.
3. **Una vez al día fuera de horas de mayor uso:** repetir la sincronización de todas las fuentes para recuperar cambios omitidos y limpiar eliminaciones. Si falla, registrar el error, avisar al responsable y reintentar; la operación es repetible. No marcar el índice como actualizado cuando la transacción falle.
4. **Al cambiar modelo, revisión del modelo o reglas de armado del texto:** generar un índice completo nuevo y comprobar la dimensión y la calidad de las respuestas antes de usarlo. Cambiar solo el chat no requiere reindexar. El código actual identifica por nombre de modelo y hash del texto, pero **no** por revisión ni por versión del preprocesamiento; reutilizar el mismo nombre tras cambiar el modelo puede dejar vectores mezclados. Antes de automatizar ese caso hay que añadir una versión explícita o usar un identificador de modelo distinto y retirar el anterior con un procedimiento controlado.

Registrar por ejecución: fuente, modelo y revisión, inicio/fin, filas leídas, actualizadas, eliminadas, sin cambios, errores y antigüedad del último índice válido. `indexar_fuente` ya devuelve leídas/actualizadas/sin cambios, pero todavía no devuelve cuántas eliminó. Alertar si una ejecución diaria falla o si el índice lleva más de 24 horas sin sincronizarse. Para catálogos grandes, paginar la lectura: ahora se carga cada tabla completa en memoria.

## Demostración reproducible

El archivo [test_demostracion_indice_nicol.py](../backend/tests/test_demostracion_indice_nicol.py) llama a `indexar_fuente` de la rama revisada con una sesión y un proveedor simulados. Así verifica la decisión de la función sin cambiar datos de SIHS.

| Caso | Antes | Cambio en tabla fuente | Resultado verificado |
|---|---|---|---|
| Modificación | ID `1` con texto `ADSO | Análisis y desarrollo | Tecnólogo` | El nombre pasa a `Análisis y desarrollo de software` | Se calcula un embedding nuevo; el `UPSERT` lleva el texto nuevo, su SHA-256 nuevo y el vector nuevo; `actualizados = 1`. |
| Eliminación | El índice contiene ID `1` | La fuente ya no devuelve esa fila | No se llama al proveedor; se ejecuta `DELETE` para los documentos de `programas` y ese modelo; `leidos = 0`. |

**Ejecución realizada:** desde una copia aislada de la rama dentro del contenedor de backend, `python -m pytest tests/test_demostracion_indice_nicol.py -q` devolvió `2 passed`. Además, `test_rag_index.py` y `test_ollama_embeddings.py` devolvieron `7 passed`. Estas pruebas verifican la lógica y las llamadas SQL; falta repetirlas con la migración aplicada, PostgreSQL/pgvector y un proveedor de embeddings disponible para afirmar que el flujo completo funciona.

## Explicación corta para presentar

«SIHS toma únicamente siete catálogos permitidos, convierte sus campos de texto en embeddings y los guarda en `rag_documentos`. Antes de recalcular, compara el hash del texto: si no cambió, conserva el vector; si cambió, genera otro y actualiza el índice. Al terminar de recorrer una fuente, borra los documentos cuyo registro original desapareció o quedó sin texto. Propongo sincronizar después de editar catálogos y hacer una revisión diaria. Probé con la función real que una modificación provoca un `UPSERT` y que una eliminación provoca un `DELETE`, sin calcular un embedding innecesario. La prueba integrada con base y Ollama sigue pendiente porque la base activa no tiene aún la tabla del índice».

## Código que respalda esta entrega

- `backend/app/ai/rag_index.py`: fuentes autorizadas, hash, lotes, `UPSERT` y limpieza.
- `backend/scripts/indexar_rag.py`: selección de fuentes y commit/rollback.
- `backend/app/ai/adapters/ollama_embeddings.py`: llamada y validación de Ollama.
- `supabase/migrations/20261130041607_asistente_rag_vectores.sql`: estructura de la tabla privada.
- `backend/tests/test_rag_index.py` y `backend/tests/test_ollama_embeddings.py`: pruebas existentes.
