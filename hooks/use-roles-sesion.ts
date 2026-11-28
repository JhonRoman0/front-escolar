import { useQuery } from "@tanstack/react-query"

import { useAuth } from "@/components/auth-provider"
import { authApi, ESTADOS_ROL_ASIGNADO } from "@/lib/api/auth"

export const CLAVE_ROLES_SESION = ["roles-sesion"] as const

export function useRolesSesion(idRolActual: number | null) {
  const { usuario, cambiandoRol } = useAuth()
  const consulta = useQuery({
    queryKey: CLAVE_ROLES_SESION,
    queryFn: () => authApi.rolesSesion(),
    enabled: !!usuario && idRolActual !== null && !cambiandoRol,
  })

  const roles = consulta.data ?? []
  const hayOtroRolActivo = roles.some(
    (rol) =>
      rol.estado === ESTADOS_ROL_ASIGNADO.ACTIVO && rol.idRol !== idRolActual
  )

  return {
    consulta,
    roles,
    hayOtroRolActivo,
    refetch: consulta.refetch,
  }
}
