import { apiFetch } from "@/lib/api"
import type {
  ModuloResponse,
  PermisoResponse,
} from "@/lib/api/modulos"

// Tipo movido a @/lib/api; se re-exporta por compatibilidad con los módulos existentes.
export type { Paginated } from "@/lib/api"
import type { Paginated } from "@/lib/api"
import type { EstadoVigencia } from "@/lib/vigencia"

// ── Roles ────────────────────────────────────────────────────────────────

export interface RolResponse {
  idRol: number
  nombre: string
  color: string | null
  accesoId: number | null
}

export interface RolRequest {
  nombre: string
  color?: string | null
  accesoId?: number | null
}

export const rolesApi = {
  async listar(soloActivos = false): Promise<RolResponse[]> {
    const params = new URLSearchParams({ soloActivos: String(soloActivos) })
    return apiFetch<RolResponse[]>(`/roles?${params.toString()}`)
  },
  async crear(data: RolRequest): Promise<RolResponse> {
    return apiFetch<RolResponse>("/roles", {
      method: "POST",
      body: JSON.stringify(data),
    })
  },
  async actualizar(id: number, data: RolRequest): Promise<RolResponse> {
    return apiFetch<RolResponse>(`/roles/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    })
  },
  async eliminar(id: number): Promise<void> {
    return apiFetch<void>(`/roles/${id}`, { method: "DELETE" })
  },
}

// ── Permisos ─────────────────────────────────────────────────────────────

export interface PermisoConModulo extends PermisoResponse {
  modulo: Pick<ModuloResponse, "idModulo" | "modulo" | "icono" | "accesoId">
}

export const permisosApi = {
  async listar(): Promise<PermisoConModulo[]> {
    return apiFetch<PermisoConModulo[]>("/permisos")
  },
}

// ── Acciones ─────────────────────────────────────────────────────────────

export interface AccionResponse {
  idAccion: number
  codigo: string
  nombre: string
  accesoId: number | null
}

export const accionesApi = {
  async listar(): Promise<AccionResponse[]> {
    return apiFetch<AccionResponse[]>("/acciones")
  },
}

// ── Roles-Permisos ───────────────────────────────────────────────────────

export interface PermisoAccionResponse {
  idPermiso: number
  codigo: string
  nombre: string
  accionesDisponibles: string[]
  accionesConcedidas: string[]
}

export interface ModuloPermisosResponse {
  idModulo: number
  modulo: string
  icono: string | null
  permisos: PermisoAccionResponse[]
}

export interface PermisosRolResponse {
  idRol: number | null
  nombreRol: string | null
  modulos: ModuloPermisosResponse[]
}

export interface RolPermisoResponse {
  idRolPermiso: number
  rol: RolResponse
  permiso: PermisoResponse
  acciones: string[]
  accesoId: number | null
}

export interface RolPermisoRequest {
  idRol: number
  idPermiso: number
  acciones?: string[]
  accesoId?: number | null
}

export const rolesPermisoApi = {
  async listar(): Promise<RolPermisoResponse[]> {
    return apiFetch<RolPermisoResponse[]>("/roles-permiso")
  },
  async porRol(idRol: number): Promise<PermisosRolResponse> {
    return apiFetch<PermisosRolResponse>(`/roles-permiso/rol/${idRol}`)
  },
  async crear(data: RolPermisoRequest): Promise<RolPermisoResponse> {
    return apiFetch<RolPermisoResponse>("/roles-permiso", {
      method: "POST",
      body: JSON.stringify(data),
    })
  },
  async actualizar(
    id: number,
    data: RolPermisoRequest
  ): Promise<RolPermisoResponse> {
    return apiFetch<RolPermisoResponse>(`/roles-permiso/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    })
  },
  async eliminar(id: number): Promise<void> {
    return apiFetch<void>(`/roles-permiso/${id}`, { method: "DELETE" })
  },
  /** Guarda de una vez todos los permisos del rol: lo que no se envía se le quita. */
  async guardarDelRol(idRol: number, permisos: PermisoDelRolRequest[]): Promise<{ cambios: number }> {
    return apiFetch<{ cambios: number }>(`/roles-permiso/rol/${idRol}`, {
      method: "PUT",
      body: JSON.stringify({ permisos }),
    })
  },
}

export interface PermisoDelRolRequest {
  idPermiso: number
  acciones: string[]
}

// ── Usuarios ─────────────────────────────────────────────────────────────

export interface UsuarioResponse {
  idUsuario: number
  nombre: string
  apellidoPat: string
  apellidoMat: string
  codigo: string
  documentoIdentidad: string | null
  accesoId: number | null
  gmail: string | null
  celular: string | null
  fechaNaci: string
  urlFoto: string | null
  pkUrlFoto: string | null
  intentosFallidos: number | null
  fechaBloqueo: string | null
  credencialesEnviadas?: boolean | null
  fechaInicioVigencia?: string | null
  fechaFinVigencia?: string | null
  estadoVigencia?: string | null
  roles: RolResponse[]
}

export interface UsuarioRequest {
  nombre: string
  apellidoPat: string
  apellidoMat: string
  documentoIdentidad?: string | null
  gmail?: string | null
  celular?: string | null
  fechaNaci: string
  fechaInicioVigencia: string
  fechaFinVigencia?: string | null
  accesoId?: number | null
  restablecerContrasena?: boolean
  urlFoto?: string | null
  pkUrlFoto?: string | null
  rolIds: number[]
  // Datos específicos del docente: solo se usan cuando el rol DOCENTE está
  // seleccionado y el usuario aún no tiene un docente activo.
  gradoAcademicoId?: number | null
  tipoContratoId?: number | null
  fechaContratacion?: string | null
  niveles?: number[]
}

export interface UsuariosFiltros {
  q?: string
  idRol?: number
  idAcceso?: number
  estadoVigencia?: EstadoVigencia
}

export const usuariosApi = {
  async validarDni(dni: string): Promise<void> {
    return apiFetch<void>(`/usuarios/validar-dni/${encodeURIComponent(dni)}`)
  },
  async listar(
    page = 0,
    size = 10,
    sort = "idUsuario,asc",
    filtros: UsuariosFiltros = {}
  ): Promise<Paginated<UsuarioResponse>> {
    const params = new URLSearchParams({
      page: String(page),
      size: String(size),
      sort,
    })
    if (filtros.q) params.set("q", filtros.q)
    if (filtros.idRol != null) params.set("idRol", String(filtros.idRol))
    if (filtros.idAcceso != null) params.set("idAcceso", String(filtros.idAcceso))
    if (filtros.estadoVigencia) params.set("estadoVigencia", filtros.estadoVigencia)
    return apiFetch<Paginated<UsuarioResponse>>(`/usuarios?${params.toString()}`)
  },
  async crear(data: UsuarioRequest): Promise<UsuarioResponse> {
    return apiFetch<UsuarioResponse>("/usuarios", {
      method: "POST",
      body: JSON.stringify(data),
    })
  },
  async actualizar(
    id: number,
    data: UsuarioRequest
  ): Promise<UsuarioResponse> {
    return apiFetch<UsuarioResponse>(`/usuarios/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    })
  },
  async reactivar(
    id: number,
    data: UsuarioRequest
  ): Promise<UsuarioResponse> {
    return apiFetch<UsuarioResponse>(`/usuarios/${id}/reactivar`, {
      method: "PUT",
      body: JSON.stringify(data),
    })
  },
  async eliminar(id: number): Promise<void> {
    return apiFetch<void>(`/usuarios/${id}`, { method: "DELETE" })
  },
  async desbloquear(id: number): Promise<void> {
    return apiFetch<void>(`/usuarios/${id}/desbloquear`, { method: "POST" })
  },
  async subirFoto(id: number, file: File): Promise<UsuarioResponse> {
    const formData = new FormData()
    formData.append("foto", file)
    return apiFetch<UsuarioResponse>(`/usuarios/${id}/foto`, {
      method: "POST",
      body: formData,
    })
  },
  async eliminarFoto(id: number): Promise<void> {
    return apiFetch<void>(`/usuarios/${id}/foto`, { method: "DELETE" })
  },
}