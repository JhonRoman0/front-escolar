"use client"

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react"
import { flushSync } from "react-dom"
import { useRouter, usePathname } from "next/navigation"
import { Loader2 } from "lucide-react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { authApi, type LoginRequest, type LoginResponse, type PermisosRolResponse, type UsuarioResponse } from "@/lib/api/auth"
import {
  ApiError,
  canonizarPermisos,
  cerrarSesionLocal,
  esContextoActual,
  getEsAdmin,
  getPermisos,
  getPermisosHash,
  idContextoSesion,
  nuevoContextoSesion,
  setEsAdmin,
  setPermisos,
  setPermisosHash,
} from "@/lib/api"
import { MOTIVO_CIERRE, SesionCerradaModal, avisoCierre } from "@/components/seguridad/sesion-cerrada-modal"
import { CambiarContrasenaDialog } from "@/components/cuenta/cambiar-contrasena-dialog"
import { VigenciaVencidaModal } from "@/components/seguridad/vigencia-vencida-modal"
import { EVENTO_REVISAR_CUENTA, EVENTO_REVISAR_PERMISOS } from "@/components/escucha-cambios"
import { mensajeError } from "@/lib/codigo-verificacion"
import { PANEL_CONTROL, RUTA_LOGIN } from "@/lib/navegacion"
import {
  EVENTO_SESION_BLOQUEADA,
  limpiarSesionBloqueada,
  marcarSesionBloqueada,
  sesionBloqueada,
  type DetalleSesionBloqueada,
} from "@/lib/sesion-bloqueada"
import {
  CODIGOS_VIGENCIA,
  MENSAJE_NO_DISPONIBLE,
  codigoVigenciaAEstado,
  esCodigoBloqueoSesion,
  esCodigoBloqueoVigencia,
  esCodigoSesionObsoleta,
  esEstadoVigenciaBloqueante,
  esEstadoVigenciaValido,
  estadoACodigoVigencia,
  mensajeEstadoVigencia,
} from "@/lib/vigencia"

const INTERVALO_VERIFICACION_PERMISOS_MS = 30_000
const RETARDO_PRIMER_CHEQUEO_PERMISOS_MS = 1_500
const RUTAS_PUBLICAS = [RUTA_LOGIN, "/sin-acceso"]
function esRutaPublica(pathname: string) {
  return (
    RUTAS_PUBLICAS.includes(pathname) ||
    pathname === "/recuperar-contrasena" ||
    pathname.startsWith("/restablecer-contrasena")
  )
}

interface AuthContextValue {
  usuario: UsuarioResponse | null
  permisos: PermisosRolResponse | null
  rolActivo: Pick<PermisosRolResponse, "idRol" | "nombreRol"> | null
  esAdmin: boolean
  cargando: boolean
  permisosCambiados: boolean
  /** Si devuelve requiereDosFactor, aún no hay sesión: falta verificarDosFactor. */
  login: (data: LoginRequest) => Promise<LoginResponse>
  verificarDosFactor: (desafio: string, codigo: string, recordar: boolean) => Promise<LoginResponse>
  seleccionarRol: (desafio: string, idRol: number) => Promise<LoginResponse>
  cambiarRol: (idRol: number) => Promise<LoginResponse>
  cambiandoRol: boolean
  logout: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<UsuarioResponse | null>(null)
  const [permisos, setPermisosState] = useState<PermisosRolResponse | null>(null)
  const [esAdmin, setEsAdminState] = useState(false)
  const [cargando, setCargando] = useState(true)
  const [permisosCambiados, setPermisosCambiados] = useState(false)
  const [cambiandoRol, setCambiandoRol] = useState(false)
  const cambiandoRolRef = useRef(false)
  const [esperandoPanel, setEsperandoPanel] = useState(false)
  const [detalleBloqueo, setDetalleBloqueo] =
    useState<DetalleSesionBloqueada | null>(() => sesionBloqueada())
  // Sesión cerrada desde fuera (permisos, roles, dispositivo, rol suspendido…): se
  // muestra el motivo con una cuenta regresiva antes de ir al login.
  const [cierre, setCierre] = useState<DetalleSesionBloqueada | null>(null)
  const nombreRolActivo = permisos?.nombreRol?.trim()
  const rolActivo =
    permisos?.idRol != null && nombreRolActivo
      ? { idRol: permisos.idRol, nombreRol: nombreRolActivo }
      : null
  const router = useRouter()
  const pathname = usePathname()
  const queryClient = useQueryClient()

  const bloqueo = detalleBloqueo ?? sesionBloqueada()
  const estadoDelUsuario = usuario?.estadoVigencia
  const estadoDeclarado = bloqueo
    ? esEstadoVigenciaValido(bloqueo.estado)
      ? bloqueo.estado
      : codigoVigenciaAEstado(bloqueo.codigo)
    : esEstadoVigenciaValido(estadoDelUsuario)
      ? estadoDelUsuario
      : undefined
  const vigenciaInvalida =
    esCodigoBloqueoVigencia(bloqueo?.codigo) ||
    esEstadoVigenciaBloqueante(estadoDeclarado) ||
    esEstadoVigenciaBloqueante(estadoDelUsuario)

  useEffect(() => {
    if (!esperandoPanel || pathname !== PANEL_CONTROL.url) return
    let cancelado = false
    Promise.resolve().then(() => {
      if (cancelado) return
      cambiandoRolRef.current = false
      setEsperandoPanel(false)
      setCambiandoRol(false)
    })
    return () => {
      cancelado = true
    }
  }, [esperandoPanel, pathname])

  async function salirPorSesionObsoleta() {
    const contexto = idContextoSesion()
    limpiarSesionBloqueada()
    await authApi.logout().catch(() => {})
    if (!esContextoActual(contexto)) return
    cerrarSesionLocal()
    if (window.location.pathname === RUTA_LOGIN) {
      setDetalleBloqueo(null)
      setUsuario(null)
      return
    }
    window.location.replace(RUTA_LOGIN)
  }

  useEffect(() => {
    let cancelado = false

    // En el login (u otra pantalla pública) no hay nada que avisar: se limpia en silencio.
    // En el sistema se muestra el aviso; al terminar su cuenta regresiva, logout().
    function avisarCierre(detalle: DetalleSesionBloqueada) {
      if (esRutaPublica(window.location.pathname)) {
        void salirPorSesionObsoleta()
        return
      }
      setCierre(detalle)
    }

    function alBloquear(event: Event) {
      const detalle = (event as CustomEvent<DetalleSesionBloqueada>).detail
      if (!detalle) return
      if (esCodigoSesionObsoleta(detalle.codigo)) {
        avisarCierre(detalle)
        return
      }
      setDetalleBloqueo(detalle)
      const estado = esEstadoVigenciaValido(detalle.estado)
        ? detalle.estado
        : codigoVigenciaAEstado(detalle.codigo)
      if (estado) {
        setUsuario((actual) =>
          actual ? { ...actual, estadoVigencia: estado } : actual
        )
      }
    }

    window.addEventListener(EVENTO_SESION_BLOQUEADA, alBloquear)

    async function verificarSesion() {
      const contexto = idContextoSesion()
      setEsAdminState(getEsAdmin())
      setPermisosState(getPermisos<PermisosRolResponse>())

      try {
        const usuario = await authApi.meSesion()
        if (!cancelado && esContextoActual(contexto)) {
          setUsuario(usuario)
          if (esEstadoVigenciaBloqueante(usuario.estadoVigencia)) {
            marcarSesionBloqueada({
              codigo: estadoACodigoVigencia(usuario.estadoVigencia),
              mensaje: mensajeEstadoVigencia(usuario.estadoVigencia),
              estado: usuario.estadoVigencia,
            })
          }
          const permisosActuales = getPermisos<PermisosRolResponse>()
          // Backfill del hash base para sesiones previas a esta verificación.
          if (permisosActuales && !getPermisosHash()) {
            setPermisosHash(canonizarPermisos(permisosActuales))
          }
        }
      } catch (error) {
        if (cancelado || !esContextoActual(contexto)) return
        if (error instanceof ApiError && error.status === 403 && esCodigoBloqueoSesion(error.body?.codigo)) {
          const codigo = String(error.body?.codigo)
          if (esCodigoSesionObsoleta(codigo)) {
            avisarCierre({
              codigo,
              mensaje: error.message,
              motivo: typeof error.body?.motivo === "string" ? error.body.motivo : null,
            })
            return
          }
          marcarSesionBloqueada({
            codigo,
            mensaje: error.message,
            estado: esEstadoVigenciaValido(error.body?.estado) ? error.body?.estado : undefined,
            fechaInicio: typeof error.body?.fechaInicio === "string" ? error.body.fechaInicio : null,
            fechaFin: typeof error.body?.fechaFin === "string" ? error.body.fechaFin : null,
          })
          return
        }
        cerrarSesionLocal()
        setUsuario(null)
      } finally {
        if (!cancelado) setCargando(false)
      }
    }

    verificarSesion()
    return () => {
      cancelado = true
      window.removeEventListener(EVENTO_SESION_BLOQUEADA, alBloquear)
    }
  }, [])

  useEffect(() => {
    if (vigenciaInvalida || cargando || cierre) return

    const enLogin = pathname === RUTA_LOGIN
    const enPublica = esRutaPublica(pathname)

    if (!usuario && !enPublica) {
      router.replace(RUTA_LOGIN)
      return
    }

    if (usuario && enLogin) {
      router.replace(PANEL_CONTROL.url)
    }
  }, [usuario, cargando, pathname, router, vigenciaInvalida, cierre])

  // Detecta cambios de permisos en la sesión activa: consulta los permisos
  // actuales (recalculados en vivo en el backend) y los compara con el snapshot
  // guardado al iniciar sesión. Si difieren, fuerza el cierre de sesión.
  useEffect(() => {
    if (cargando || vigenciaInvalida || !usuario || permisosCambiados || cambiandoRol || cierre) return
    let cancelado = false
    const contexto = idContextoSesion()

    async function verificarPermisos() {
      try {
        const actuales = await authApi.mePermisos()
        if (cancelado || !esContextoActual(contexto)) return
        const base = getPermisosHash()
        const guardados = getPermisos<PermisosRolResponse>()
        // Solo cuenta el rol: renombrarlo no cambia lo que puede hacer (se actualiza en revisarCuenta).
        const mismoRolActivo = !guardados || guardados.idRol === actuales.idRol
        if (
          (base && canonizarPermisos(actuales) !== base) ||
          !mismoRolActivo
        ) {
          setPermisosCambiados(true)
        }
      } catch {
        // El 401 ya lo maneja apiFetch (logout normal); otros errores se ignoran.
      }
    }

    const primerChequeo = window.setTimeout(
      verificarPermisos,
      RETARDO_PRIMER_CHEQUEO_PERMISOS_MS
    )
    const intervalo = window.setInterval(
      verificarPermisos,
      INTERVALO_VERIFICACION_PERMISOS_MS
    )
    window.addEventListener("focus", verificarPermisos)
    // Un aviso en vivo de cambios en Accesos: se revisa al momento.
    window.addEventListener(EVENTO_REVISAR_PERMISOS, verificarPermisos)
    return () => {
      cancelado = true
      window.clearTimeout(primerChequeo)
      window.clearInterval(intervalo)
      window.removeEventListener("focus", verificarPermisos)
      window.removeEventListener(EVENTO_REVISAR_PERMISOS, verificarPermisos)
    }
  }, [usuario, cargando, permisosCambiados, vigenciaInvalida, cambiandoRol, cierre])

  // Datos de la cuenta en vivo: ante un aviso se vuelven a pedir. Sin skipLogout:
  // si la sesión ya no vale (p. ej. se quitó este dispositivo), apiFetch lleva al login.
  const haySesion = !!usuario
  useEffect(() => {
    if (!haySesion || cambiandoRol) return
    const contexto = idContextoSesion()
    async function revisarCuenta() {
      try {
        const [actual, permisosActuales] = await Promise.all([authApi.me(), authApi.mePermisos()])
        if (!esContextoActual(contexto)) return
        // Solo se reemplaza si cambió algo (evita volver a pintar sin motivo).
        setUsuario((previo) =>
          previo && JSON.stringify(previo) === JSON.stringify(actual) ? previo : actual
        )
        // Cambian sus secciones o hijos (vínculo) o el nombre de su rol, no sus permisos.
        // Se actualiza en silencio; si cambiaron los permisos, decide verificarPermisos.
        const guardados = getPermisos<PermisosRolResponse>()
        if (
          guardados &&
          guardados.idRol === permisosActuales.idRol &&
          canonizarPermisos(guardados) === canonizarPermisos(permisosActuales) &&
          (guardados.vinculo !== permisosActuales.vinculo ||
            guardados.nombreRol !== permisosActuales.nombreRol)
        ) {
          setPermisos(permisosActuales)
          setPermisosState(permisosActuales)
        }
      } catch {
        // 401: apiFetch ya cerró la sesión; otros errores: se reintenta en el próximo aviso.
      }
    }
    window.addEventListener(EVENTO_REVISAR_CUENTA, revisarCuenta)
    return () => window.removeEventListener(EVENTO_REVISAR_CUENTA, revisarCuenta)
  }, [haySesion, cambiandoRol])

  function abrirSesionSiCorresponde(resp: LoginResponse): LoginResponse {
    if (!resp.requiereDosFactor && !resp.requiereSeleccionRol) {
      abrirSesion(resp)
    }
    return resp
  }

  async function login(data: LoginRequest): Promise<LoginResponse> {
    return abrirSesionSiCorresponde(await authApi.login(data))
  }

  async function verificarDosFactor(desafio: string, codigo: string, recordar: boolean) {
    return abrirSesionSiCorresponde(
      await authApi.verificarDosFactor(desafio, codigo, recordar)
    )
  }

  async function seleccionarRol(desafio: string, idRol: number): Promise<LoginResponse> {
    const resp = await authApi.seleccionarRol(desafio, idRol)
    abrirSesion(resp)
    return resp
  }

  async function cambiarRol(idRol: number): Promise<LoginResponse> {
    if (cambiandoRolRef.current) {
      throw new Error("Ya hay un cambio de rol en curso.")
    }
    cambiandoRolRef.current = true

    const contexto = nuevoContextoSesion()
    const anterior: LoginResponse = { token: null, usuario, permisos, esAdmin }
    let aplicado = false

    try {
      flushSync(() => setCambiandoRol(true))
      await queryClient.cancelQueries()
      const resp = await authApi.cambiarRol(idRol)
      if (!esContextoActual(contexto)) {
        throw new Error("La sesión cambió mientras se procesaba el rol.")
      }
      if (!resp.usuario || !resp.permisos) {
        throw new Error("No se pudo cambiar de rol. Vuelve a intentarlo.")
      }
      queryClient.clear()
      abrirSesion(resp)
      setEsperandoPanel(true)
      aplicado = true
      return resp
    } catch (error) {
      await queryClient.cancelQueries()
      if (!esContextoActual(contexto)) throw error

      const bloqueo = sesionBloqueada()
      if (bloqueo && esCodigoSesionObsoleta(bloqueo.codigo)) throw error

      if (
        anterior.usuario &&
        anterior.permisos &&
        (await contextoAnteriorSigueValido(contexto, anterior.permisos))
      ) {
        queryClient.invalidateQueries()
        abrirSesion(anterior, false)
        toast.error(mensajeError(error, "No se pudo cambiar de rol"))
        throw error
      }

      const bloqueoTrasValidacion = sesionBloqueada()
      if (
        !bloqueoTrasValidacion ||
        !esCodigoSesionObsoleta(bloqueoTrasValidacion.codigo)
      ) {
        marcarSesionBloqueada({
          codigo: CODIGOS_VIGENCIA.TOKEN_OBSOLETO,
          mensaje: "Tu sesión quedó desactualizada. Vuelve a iniciar sesión.",
        })
      }
      throw error
    } finally {
      if (!aplicado) {
        cambiandoRolRef.current = false
        setCambiandoRol(false)
      }
    }
  }

  async function contextoAnteriorSigueValido(
    contexto: number,
    permisosAnteriores: PermisosRolResponse
  ): Promise<boolean> {
    if (!esContextoActual(contexto)) return false
    try {
      const [actual, permisos] = await Promise.all([
        authApi.meSesion(),
        authApi.mePermisos(),
      ])
      return (
        esContextoActual(contexto) &&
        !!actual &&
        !sesionBloqueada() &&
        permisos.idRol === permisosAnteriores.idRol &&
        permisos.nombreRol === permisosAnteriores.nombreRol &&
        permisos.vinculo === permisosAnteriores.vinculo &&
        canonizarPermisos(permisos) === canonizarPermisos(permisosAnteriores)
      )
    } catch {
      return false
    }
  }

  function abrirSesion(resp: LoginResponse, redirigir = true) {
    if (!resp.usuario || !resp.permisos) return
    limpiarSesionBloqueada()
    setDetalleBloqueo(null)
    setEsAdmin(resp.esAdmin)
    setPermisos(resp.permisos)
    setPermisosHash(canonizarPermisos(resp.permisos))
    setEsAdminState(resp.esAdmin)
    setPermisosState(resp.permisos)
    setUsuario(resp.usuario)
    setPermisosCambiados(false)
    if (redirigir) router.replace(PANEL_CONTROL.url)
  }

  function logout() {
    nuevoContextoSesion()
    cambiandoRolRef.current = false
    setCambiandoRol(false)
    setEsperandoPanel(false)
    limpiarSesionBloqueada()
    setDetalleBloqueo(null)
    setCierre(null)
    void authApi.logout().catch(() => {})
    cerrarSesionLocal()
    setUsuario(null)
    setPermisosState(null)
    setEsAdminState(false)
    setPermisosCambiados(false)
    router.replace(RUTA_LOGIN)
  }

  if (cargando) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    )
  }

  if (vigenciaInvalida) {
    const detalleModal = bloqueo ?? {
      codigo: estadoDeclarado
        ? estadoACodigoVigencia(estadoDeclarado)
        : CODIGOS_VIGENCIA.NO_DISPONIBLE,
      mensaje: estadoDeclarado
        ? mensajeEstadoVigencia(estadoDeclarado)
        : MENSAJE_NO_DISPONIBLE,
      estado: estadoDeclarado,
    }
    // Vigencia vencida o no iniciada: aviso con cuenta regresiva. Cuenta inactiva o
    // no disponible: el aviso de siempre, que espera a que el usuario cierre sesión.
    const porVigencia =
      detalleModal.codigo === CODIGOS_VIGENCIA.VENCIDA ||
      detalleModal.codigo === CODIGOS_VIGENCIA.NO_INICIADA
    return (
      <AuthContext.Provider value={{ usuario, permisos, rolActivo, esAdmin, cargando, permisosCambiados, login, verificarDosFactor, seleccionarRol, cambiarRol, cambiandoRol, logout }}>
        {porVigencia ? (
          <SesionCerradaModal aviso={avisoCierre(detalleModal, usuario)} onCerrarSesion={logout} />
        ) : (
          <VigenciaVencidaModal
            detalle={detalleModal}
            usuario={usuario}
            onCerrarSesion={logout}
          />
        )}
      </AuthContext.Provider>
    )
  }

  // Cierre por permisos u otro motivo; también si la comparación de permisos detecta un cambio.
  const avisoDeCierre = cierre
    ? avisoCierre(cierre, usuario)
    : usuario && permisosCambiados
      ? avisoCierre({ codigo: CODIGOS_VIGENCIA.TOKEN_OBSOLETO, mensaje: "", motivo: MOTIVO_CIERRE.PERMISOS }, usuario)
      : null
  // Al recargar con la sesión ya cerrada no hay usuario: solo se muestra el aviso.
  if (avisoDeCierre && !usuario) {
    return (
      <AuthContext.Provider value={{ usuario, permisos, rolActivo, esAdmin, cargando, permisosCambiados, login, verificarDosFactor, seleccionarRol, cambiarRol, cambiandoRol, logout }}>
        <SesionCerradaModal aviso={avisoDeCierre} onCerrarSesion={logout} />
      </AuthContext.Provider>
    )
  }

  // El sistema queda difuminado detrás del modal. Sus consultas fallan con 403
  // mientras tanto, por eso se recargan al completar el cambio.
  const cambioPendiente = !!usuario?.debeCambiarContrasena && !esRutaPublica(pathname)

  function onContrasenaCambiada() {
    const contexto = idContextoSesion()
    limpiarSesionBloqueada()
    setDetalleBloqueo(null)
    setUsuario((u) => (u ? { ...u, debeCambiarContrasena: false } : u))
    void authApi
      .meSesion()
      .then((actual) => {
        if (!esContextoActual(contexto)) return
        setUsuario(actual)
        void queryClient.invalidateQueries()
      })
      .catch(() => {})
  }

  return (
    <AuthContext.Provider value={{ usuario, permisos, rolActivo, esAdmin, cargando, permisosCambiados, login, verificarDosFactor, seleccionarRol, cambiarRol, cambiandoRol, logout }}>
      {children}
      {cambioPendiente && (
        <CambiarContrasenaDialog
          open
          obligatorio
          onCambiada={onContrasenaCambiada}
          onCerrarSesion={logout}
        />
      )}
      {avisoDeCierre && <SesionCerradaModal aviso={avisoDeCierre} onCerrarSesion={logout} />}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error("useAuth debe usarse dentro de AuthProvider")
  }
  return ctx
}