-- Índice interno de la demo. No se expone por PostgREST; el backend aplica
-- permisos sobre las fuentes antes de devolver resultados al usuario.
create extension if not exists vector with schema extensions;
create schema if not exists sihs_private;
revoke all on schema sihs_private from public, anon, authenticated;

create table sihs_private.rag_documentos (
    tabla_origen text not null,
    id_origen text not null,
    contenido text not null,
    contenido_hash text not null,
    modelo text not null,
    dimension integer not null check (dimension > 0),
    embedding extensions.vector not null,
    indexado_en timestamptz not null default now(),
    primary key (tabla_origen, id_origen, modelo),
    check (extensions.vector_dims(embedding) = dimension)
);

alter table sihs_private.rag_documentos enable row level security;
revoke all on sihs_private.rag_documentos from public, anon, authenticated;

-- No se crea índice ANN: los modelos pueden tener dimensiones diferentes y
-- el volumen de la demo permite búsqueda exacta. Medir antes de añadir uno.
