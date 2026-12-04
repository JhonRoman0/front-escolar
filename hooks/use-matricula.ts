import { EVALUACIONES_KEY, NOTAS_FINALES_KEY } from "@/lib/query-keys"
import {
  useMutation,
  useQuery,
} from "@tanstack/react-query"
import { SOLO_LECTURA } from "@/lib/query-client"

import { useInvalidarMutacion } from "@/hooks/use-invalidar"
import {
  matriculasApi,
  type InscripcionRequest,
  type MatriculaEdicionRequest,
  type TipoIngresoMatricula,
} from "@/lib/api/matricula"

const KEYS = {
  matriculas: ["matriculas"] as const,
  // Alumnos y apoderados se crean desde la matrícula.
  alumnos: ["alumnos"] as const,
  apoderados: ["apoderados"] as const,
}

export function useMatriculas(page: number, size = 10, idAcceso?: number, idAnio?: number,
                              habilitado = true, tipoIngreso?: TipoIngresoMatricula) {
  return useQuery({
    queryKey: [...KEYS.matriculas, page, size, idAcceso ?? null, idAnio ?? null, tipoIngreso ?? null],
    queryFn: () => matriculasApi.listar(page, size, idAcceso, idAnio, tipoIngreso),
    enabled: habilitado,
    placeholderData: (previousData, previousQuery) =>
      previousQuery?.queryKey[3] === (idAcceso ?? null)
      && previousQuery?.queryKey[4] === (idAnio ?? null)
      && previousQuery?.queryKey[5] === (tipoIngreso ?? null)
        ? previousData
        : undefined,
  })
}

export function useMatriculasParaFiltrar(
  idAnio: number | undefined,
  idAcceso: number | undefined,
  tipoIngreso: TipoIngresoMatricula | undefined,
  habilitado: boolean
) {
  return useQuery({
    queryKey: [...KEYS.matriculas, "listado-completo", idAnio, idAcceso, tipoIngreso],
    enabled: habilitado && idAnio != null,
    staleTime: 60_000,
    queryFn: async ({ signal }) => {
      const size = 100
      const primera = await matriculasApi.listar(0, size, idAcceso, idAnio, tipoIngreso)
      const filas = [...primera.content]
      for (let pagina = 1; pagina < primera.totalPages; pagina++) {
        signal.throwIfAborted()
        const datos = await matriculasApi.listar(pagina, size, idAcceso, idAnio, tipoIngreso)
        filas.push(...datos.content)
      }
      return filas
    },
  })
}

/** Notas finales que le faltan en periodos cerrados: se avisa antes del cambio de sección. */
export function usePendientesCambioSeccion(id: number, habilitado: boolean) {
  return useQuery({
    queryKey: [...KEYS.matriculas, "pendientes-cambio", id],
    queryFn: () => matriculasApi.pendientesCambioSeccion(id),
    enabled: habilitado,
  })
}

export function useMatricula(id?: number) {
  return useQuery({
    queryKey: [...KEYS.matriculas, "detalle", id],
    queryFn: () => matriculasApi.porId(id as number),
    enabled: !!id,
  })
}

export function usePagosMatricula(id?: number) {
  return useQuery({
    queryKey: [...KEYS.matriculas, "pagos", id],
    queryFn: () => matriculasApi.pagos(id as number),
    enabled: !!id,
  })
}

/** Grados y secciones con cupo en los que el alumno puede matricularse ese año. */
export function useOpcionesMatricula(idAnio: number | null, idAlumno?: number | null, idMatricula?: number | null) {
  return useQuery({
    queryKey: [...KEYS.matriculas, "opciones", idAnio, idAlumno ?? null, idMatricula ?? null],
    queryFn: () => matriculasApi.opciones(idAnio as number, idAlumno, idMatricula),
    enabled: !!idAnio,
  })
}

export function useBuscarAlumnoInscripcion() {
  return useMutation({ mutationFn: (dni: string) => matriculasApi.buscarAlumno(dni), meta: SOLO_LECTURA })
}

export function useBuscarApoderadoInscripcion() {
  return useMutation({
    mutationFn: ({ dni, idAlumno }: { dni: string; idAlumno?: number | null }) =>
      matriculasApi.buscarApoderado(dni, idAlumno),
    meta: SOLO_LECTURA,
  })
}

export function useCrudMatriculas() {
  const invalidar = useInvalidarMutacion(KEYS.matriculas, KEYS.alumnos, KEYS.apoderados, EVALUACIONES_KEY, NOTAS_FINALES_KEY)
  return {
    validar: useMutation({
      mutationFn: (data: InscripcionRequest) => matriculasApi.validar(data),
    }),
    inscribir: useMutation({
      mutationFn: ({ data, foto, comprobante }: { data: InscripcionRequest; foto: File | null; comprobante: File | null }) =>
        matriculasApi.inscribir(data, foto, comprobante),
      onSuccess: invalidar,
    }),
    editar: useMutation({
      mutationFn: ({ id, data, comprobante }: { id: number; data: MatriculaEdicionRequest; comprobante: File | null }) =>
        matriculasApi.editar(id, data, comprobante),
      onSuccess: invalidar,
    }),
    cambioSeccion: useMutation({
      mutationFn: ({
        id,
        idGradoSeccion,
        motivo,
      }: {
        id: number
        idGradoSeccion: number
        motivo?: string
      }) => matriculasApi.cambioSeccion(id, idGradoSeccion, motivo),
      onSuccess: invalidar,
    }),
    eliminar: useMutation({
      mutationFn: (id: number) => matriculasApi.eliminar(id),
      onSuccess: invalidar,
    }),
  }
}
