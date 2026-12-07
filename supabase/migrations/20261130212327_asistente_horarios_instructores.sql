-- Ampliación exclusiva para el backend de gestión. No concede acceso a
-- correos, documentos, credenciales ni al resto de columnas de usuarios.
grant select ("idHorario", "horaInicio", "horaFin", "idFicha", "idTrimestre", activo, publicado)
    on public.horarios to sihs_asistente_lectura;
create policy sihs_asistente_lectura on public.horarios for select to sihs_asistente_lectura using (true);

create schema if not exists sihs_consultas;
revoke all on schema sihs_consultas from public, anon, authenticated;
grant usage on schema sihs_consultas to sihs_asistente_lectura;

-- La vista usa los permisos de su propietario y expone deliberadamente solo
-- el directorio mínimo de instructores al rol interno de gestión. Sus tablas
-- fuente siguen sin permisos directos para ese rol. No dar acceso al esquema
-- o vista a anon/authenticated; revisar propietario, dependencias y RLS si
-- se modifica esta definición. EXISTS evita contar un usuario varias veces.
create view sihs_consultas.instructores with (security_barrier = true) as
select u."idUsuario", u.nombre, u.estado
from public.usuarios u
where exists (
    select 1 from public.usuario_rol ur
    join public.roles r on r."idRol" = ur."idRol"
    where ur."idUsuario" = u."idUsuario" and r.nombre = 'Instructor'
);
revoke all on sihs_consultas.instructores from public, anon, authenticated;
grant select on sihs_consultas.instructores to sihs_asistente_lectura;
