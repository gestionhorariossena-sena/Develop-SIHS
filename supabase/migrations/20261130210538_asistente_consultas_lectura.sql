-- Acceso de lectura del asistente SOLO para el flujo autenticado de gestión.
-- El rol de conexión se crea y su contraseña se configura por separado; nunca
-- otorgar esta membresía a anon, authenticated ni a usuarios de aplicación.
-- Las políticas permiten todas las filas de estas cinco tablas a la conexión
-- del backend; por ello esta capacidad no es apta para Instructor/Aprendiz.
do $$
begin
    if not exists (select 1 from pg_roles where rolname = 'sihs_asistente_lectura') then
        create role sihs_asistente_lectura nologin nosuperuser nobypassrls nocreatedb nocreaterole noinherit;
    elsif exists (select 1 from pg_roles where rolname = 'sihs_asistente_lectura'
                  and (rolcanlogin or rolsuper or rolbypassrls or rolcreatedb or rolcreaterole or rolinherit)) then
        raise exception 'El rol sihs_asistente_lectura existente no cumple las restricciones';
    end if;
end $$;
grant usage on schema public to sihs_asistente_lectura;
grant select ("idPrograma", "codigoPrograma", "nombrePrograma", "nivelFormacion", activo)
    on public.programas to sihs_asistente_lectura;
grant select ("idCompetencia", codigo, descripcion, "idPrograma")
    on public.competencias_formacion to sihs_asistente_lectura;
grant select ("idResultado", codigo, descripcion, "idCompetencia", "horasAsignadas", "numeroFase")
    on public.resultados_aprendizaje to sihs_asistente_lectura;
grant select ("idFicha", "codigoFicha", "idPrograma", "idTrimestre", "faseActual")
    on public.fichas to sihs_asistente_lectura;
grant select ("idTrimestre", nombre, estado, "fechaInicio", "fechaFin")
    on public.trimestres to sihs_asistente_lectura;

create policy sihs_asistente_lectura on public.programas for select to sihs_asistente_lectura using (true);
create policy sihs_asistente_lectura on public.competencias_formacion for select to sihs_asistente_lectura using (true);
create policy sihs_asistente_lectura on public.resultados_aprendizaje for select to sihs_asistente_lectura using (true);
create policy sihs_asistente_lectura on public.fichas for select to sihs_asistente_lectura using (true);
create policy sihs_asistente_lectura on public.trimestres for select to sihs_asistente_lectura using (true);
