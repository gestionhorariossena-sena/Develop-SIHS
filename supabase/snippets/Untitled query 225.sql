SELECT DISTINCT
    h1."idHorario" AS horario_1,
    h2."idHorario" AS horario_2,
    t.nombre AS periodo,
    d."nombreDia",
    h1."horaInicio" AS inicio_1,
    h1."horaFin" AS fin_1,
    h2."horaInicio" AS inicio_2,
    h2."horaFin" AS fin_2,

    h1."idInstructor" = h2."idInstructor"
        AS cruce_instructor,

    h1."idAmbiente" = h2."idAmbiente"
        AS cruce_ambiente,

    h1."idFicha" = h2."idFicha"
        AS cruce_ficha

FROM public.horarios h1

JOIN public.horarios h2
    ON h1."idHorario" < h2."idHorario"
    AND h1."idTrimestre" = h2."idTrimestre"

JOIN public.horario_dia hd1
    ON h1."idHorario" = hd1."idHorario"

JOIN public.horario_dia hd2
    ON h2."idHorario" = hd2."idHorario"
    AND hd1."idDia" = hd2."idDia"

JOIN public."diasDeLaSemana" d
    ON hd1."idDia" = d."idDia"

JOIN public.trimestres t
    ON h1."idTrimestre" = t."idTrimestre"

WHERE h1.activo = true
  AND h2.activo = true

  AND h1."horaInicio" < h2."horaFin"
  AND h2."horaInicio" < h1."horaFin"

  AND (
      h1."idInstructor" = h2."idInstructor"
      OR h1."idAmbiente" = h2."idAmbiente"
      OR h1."idFicha" = h2."idFicha"
  )

ORDER BY horario_1, horario_2, d."nombreDia";