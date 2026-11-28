import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
import vm from "node:vm"
import ts from "typescript"

const requireModule = createRequire(import.meta.url)

export class ApiError extends Error {
  constructor(message, status = 0, body = {}) {
    super(message)
    this.name = "ApiError"
    this.status = status
    this.body = body
  }
}

export function cargar(ruta, modulos, jsx = false, globales = {}) {
  const fuente = readFileSync(new URL(`../${ruta}`, import.meta.url), "utf8")
  const salida = ts.transpileModule(fuente, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      ...(jsx ? { jsx: ts.JsxEmit.React } : {}),
    },
  }).outputText
  const exports = {}
  vm.runInNewContext(salida, {
    exports,
    require: (nombre) => nombre in modulos ? modulos[nombre] : requireModule(nombre),
    React: modulos.react,
    Error,
    console,
    process: { env: {} },
    ...globales,
  })
  return exports
}

export const codigoVerificacion = cargar("lib/codigo-verificacion.ts", {
  "@/lib/api": { ApiError },
})

export const ESTADOS_ROL_ASIGNADO = {
  ACTIVO: "ACTIVO",
  INACTIVO: "INACTIVO",
  SUSPENDIDO: "SUSPENDIDO",
}

export function crearReact() {
  const slots = []
  const efectos = []
  const pendientes = []
  let cursor = 0
  let cambio = false

  function distinto(anterior, siguiente) {
    return !anterior || siguiente.length !== anterior.length ||
      siguiente.some((valor, i) => !Object.is(valor, anterior[i]))
  }

  const React = {
    createElement(type, props, ...children) {
      return { type, props: { ...(props ?? {}), children } }
    },
    createContext(valor) {
      const contexto = { Provider: () => null, valor }
      return contexto
    },
    useContext(contexto) {
      return contexto.valor
    },
    useState(inicial) {
      const indice = cursor++
      if (!(indice in slots)) {
        slots[indice] = typeof inicial === "function" ? inicial() : inicial
      }
      return [slots[indice], (valor) => {
        const siguiente = typeof valor === "function" ? valor(slots[indice]) : valor
        if (!Object.is(siguiente, slots[indice])) {
          slots[indice] = siguiente
          cambio = true
        }
      }]
    },
    useEffect(fn, dependencias) {
      const indice = cursor++
      if (!efectos[indice] || distinto(dependencias, efectos[indice].dependencias)) {
        pendientes.push(() => {
          efectos[indice]?.limpieza?.()
          efectos[indice] = { dependencias, limpieza: fn() }
        })
      }
    },
    useRef(inicial) {
      const indice = cursor++
      if (!(indice in slots)) slots[indice] = { current: inicial }
      return slots[indice]
    },
    useCallback(fn, dependencias) {
      const indice = cursor++
      if (!slots[indice] || distinto(dependencias, slots[indice].dependencias)) {
        slots[indice] = { fn, dependencias }
      }
      return slots[indice].fn
    },
    useMemo(fn, dependencias) {
      const indice = cursor++
      if (!slots[indice] || distinto(dependencias, slots[indice].dependencias)) {
        slots[indice] = { valor: fn(), dependencias }
      }
      return slots[indice].valor
    },
  }

  function render(fn, args = []) {
    let vueltas = 0
    let resultado
    do {
      assert.ok(++vueltas < 20, "El componente debe estabilizar sus renderizados")
      cambio = false
      cursor = 0
      pendientes.length = 0
      resultado = fn(...args)
    } while (cambio)
    return resultado
  }

  return { React, render, slots, efectos, pendientes }
}

export function elementos(arbol) {
  if (arbol === null || arbol === undefined || typeof arbol !== "object") return []
  if (Array.isArray(arbol)) return arbol.flatMap(elementos)
  return [arbol, ...Object.values(arbol.props ?? {}).flatMap(elementos)]
}

export function porTipo(arbol, tipo) {
  return elementos(arbol).filter((elemento) => elemento.type === tipo)
}

export function texto(arbol) {
  if (arbol === null || arbol === undefined) return ""
  if (Array.isArray(arbol)) return arbol.map(texto).join(" ")
  if (typeof arbol !== "object") return String(arbol)
  return texto(arbol.props?.children)
}

export function diferida() {
  let resolve, reject
  const promise = new Promise((ok, error) => { resolve = ok; reject = error })
  return { promise, resolve, reject }
}

export function usuario(overrides = {}) {
  return {
    idUsuario: 1,
    nombre: "Ana",
    apellidoPat: "Ruiz",
    apellidoMat: "Paz",
    codigo: "DOC001",
    documentoIdentidad: "87654321",
    accesoId: 1,
    gmail: "ana@example.com",
    fechaNaci: "1990-01-01",
    urlFoto: null,
    pkUrlFoto: null,
    intentosFallidos: 0,
    fechaBloqueo: null,
    nombreRol: "DOCENTE",
    roles: [{ idRol: 11, nombre: "Docente", accesoId: 1 }],
    debeCambiarContrasena: false,
    ...overrides,
  }
}

export function permisos(overrides = {}) {
  return {
    idRol: 11,
    nombreRol: "DOCENTE",
    modulos: [],
    vinculo: "DOCENTE",
    ...overrides,
  }
}

export function respuestaDirecta(overrides = {}) {
  return {
    token: "token-de-sesion",
    usuario: usuario(),
    permisos: permisos(),
    esAdmin: false,
    ...overrides,
  }
}

export function respuestaDosFactor() {
  return {
    token: null,
    usuario: null,
    permisos: null,
    esAdmin: false,
    requiereDosFactor: true,
    desafio: "desafio-2fa",
    correoEnmascarado: "a***@example.com",
    segundosReenvio: 45,
    minutosCodigo: 5,
  }
}

export function rolesSeleccion() {
  return [
    { idRol: 11, nombre: "Docente", estado: ESTADOS_ROL_ASIGNADO.ACTIVO },
    { idRol: 12, nombre: "Apoderado", estado: ESTADOS_ROL_ASIGNADO.SUSPENDIDO },
    { idRol: 13, nombre: "Administrativo", estado: ESTADOS_ROL_ASIGNADO.INACTIVO },
  ]
}

export function respuestaSeleccion() {
  return {
    token: null,
    usuario: usuario(),
    permisos: null,
    esAdmin: false,
    requiereSeleccionRol: true,
    desafioSeleccionRol: "desafio-seleccion",
    roles: rolesSeleccion(),
  }
}

export function crearWizard(opciones = {}) {
  const react = crearReact()
  const toast = {
    errores: [],
    exitos: [],
    error(mensaje) { toast.errores.push(mensaje) },
    success(mensaje) { toast.exitos.push(mensaje) },
  }
  const llamadas = { verificar: [], seleccionar: [], reenviar: [] }
  const auth = {
    verificarDosFactor: async (...args) => {
      llamadas.verificar.push(args)
      return opciones.verificar ? opciones.verificar(...args) : respuestaDirecta()
    },
    seleccionarRol: async (...args) => {
      llamadas.seleccionar.push(args)
      return opciones.seleccionar ? opciones.seleccionar(...args) : respuestaDirecta()
    },
  }
  const authApi = {
    reenviarDosFactor: async (desafio) => {
      llamadas.reenviar.push(desafio)
      return opciones.reenviar ? opciones.reenviar(desafio) : {}
    },
  }
  const modulos = {
    react: react.React,
    "next/link": "Enlace",
    "lucide-react": { Loader2: "Loader2" },
    sonner: { toast },
    "@/components/form-login": { LoginForm: "LoginForm" },
    "@/components/shared/layout-acceso": { LayoutAcceso: "LayoutAcceso" },
    "@/components/shared/campo-texto-acceso": { botonAcceso: "boton-acceso" },
    "@/components/auth/paso-codigo": { PasoCodigo: "PasoCodigo", useCuentaRegresiva: () => {} },
    "@/components/auth/selector-rol": { SelectorRol: "SelectorRol" },
    "@/components/ui/button": { Button: "Button" },
    "@/components/ui/checkbox": { Checkbox: "Checkbox" },
    "@/lib/utils": { cn: (...valores) => valores.filter(Boolean).join(" ") },
    "@/components/auth-provider": { useAuth: () => auth },
    "@/lib/api/auth": { authApi, ESTADOS_ROL_ASIGNADO },
    "@/lib/api": { ApiError },
    "@/lib/codigo-verificacion": codigoVerificacion,
  }
  const { IngresoWizard } = cargar("components/auth/ingreso-wizard.tsx", modulos, true)
  const props = [{ onRespuesta: () => {} }]
  let arbol = react.render(IngresoWizard, props)

  function actualizar() {
    arbol = react.render(IngresoWizard, props)
    return arbol
  }

  function responder(respuesta) {
    actualizar()
    const formulario = porTipo(arbol, "LoginForm")[0]
    assert.ok(formulario, "Debe estar en el paso de credenciales")
    formulario.props.onRespuesta(respuesta)
    return estadoActual()
  }

  function ponerCodigo(codigo) {
    actualizar()
    const paso = porTipo(arbol, "PasoCodigo")[0]
    assert.ok(paso, "Debe estar en el paso del código")
    paso.props.onCodigo(codigo)
    return actualizar()
  }

  function confiarDispositivo() {
    actualizar()
    porTipo(arbol, "Checkbox")[0].props.onCheckedChange(true)
    return actualizar()
  }

  async function verificar() {
    actualizar()
    const paso = porTipo(arbol, "PasoCodigo")[0]
    assert.ok(paso, "Debe estar en el paso del código")
    await paso.props.onVerificar()
    return estadoActual()
  }

  async function reenviar() {
    actualizar()
    const paso = porTipo(arbol, "PasoCodigo")[0]
    assert.ok(paso, "Debe estar en el paso del código")
    await paso.props.onReenviar()
    return estadoActual()
  }

  function selector() {
    actualizar()
    return porTipo(arbol, "SelectorRol")[0]?.props
  }

  async function confirmar() {
    actualizar()
    const boton = porTipo(arbol, "Button")[0]
    assert.ok(boton, "Debe existir el botón de ingreso")
    await boton.props.onClick()
    return estadoActual()
  }

  function botonVolver() {
    return elementos(arbol).find((elemento) =>
      elemento.type === "button" &&
      (texto(elemento).includes("Volver al inicio de sesión") || texto(elemento).includes("Usar otra cuenta"))
    )
  }

  function volver() {
    actualizar()
    const boton = botonVolver()
    assert.ok(boton, "Debe existir el enlace de regreso")
    boton.props.onClick()
    return estadoActual()
  }

  function estadoActual() {
    actualizar()
    return {
      credenciales: porTipo(arbol, "LoginForm").length === 1,
      codigo: porTipo(arbol, "PasoCodigo").length === 1,
      seleccion: porTipo(arbol, "SelectorRol").length === 1,
      paso: porTipo(arbol, "PasoCodigo")[0]?.props,
      selector: selector(),
      volverDeshabilitado: botonVolver()?.props.disabled,
    }
  }

  return {
    responder,
    ponerCodigo,
    confiarDispositivo,
    verificar,
    reenviar,
    confirmar,
    volver,
    estadoActual,
    llamadas,
    toast,
  }
}

export function crearProvider(opciones = {}) {
  const react = crearReact()
  const router = {
    pathname: "/login",
    llamadas: [],
    replace(...args) {
      router.llamadas.push(args)
      router.pathname = args[0]
    },
  }
  const queryClient = {
    cancelQueries: () => {},
    clear: () => {},
    invalidateQueries: () => {},
  }
  const persistidas = []
  const llamadas = { login: [], verificar: [], seleccionar: [] }
  const authApi = {
    login: async (datos) => {
      llamadas.login.push(datos)
      return opciones.login ? opciones.login(datos) : respuestaDirecta()
    },
    verificarDosFactor: async (...args) => {
      llamadas.verificar.push(args)
      return opciones.verificar ? opciones.verificar(...args) : respuestaDirecta()
    },
    seleccionarRol: async (...args) => {
      llamadas.seleccionar.push(args)
      return opciones.seleccionar ? opciones.seleccionar(...args) : respuestaDirecta()
    },
    meSesion: async () => usuario(),
    mePermisos: async () => permisos(),
    me: async () => usuario(),
    logout: async () => {},
  }
  const api = {
    ApiError,
    getEsAdmin: () => false,
    getPermisos: () => null,
    getPermisosHash: () => null,
    setEsAdmin: (valor) => persistidas.push(["esAdmin", valor]),
    setPermisos: (valor) => persistidas.push(["permisos", valor]),
    setPermisosHash: (valor) => persistidas.push(["hash", valor]),
    canonizarPermisos: (valor) => JSON.stringify(valor?.modulos ?? []),
    cerrarSesionLocal: () => persistidas.push(["cerrar", true]),
    idContextoSesion: () => 1,
    nuevoContextoSesion: () => 2,
    esContextoActual: () => true,
  }
  const vigencia = {
    CODIGOS_VIGENCIA: {
      TOKEN_OBSOLETO: "VIGENCIA_TOKEN_OBSOLETO",
      NO_DISPONIBLE: "VIGENCIA_ROL_NO_DISPONIBLE",
      CAMBIO_CONTRASENA: "CAMBIO_CONTRASENA_REQUERIDO",
    },
    MENSAJE_NO_DISPONIBLE: "No se pudo verificar la vigencia de su cuenta.",
    codigoVigenciaAEstado: () => undefined,
    esCodigoBloqueoSesion: () => false,
    esCodigoBloqueoVigencia: () => false,
    esCodigoSesionObsoleta: () => false,
    esEstadoVigenciaBloqueante: () => false,
    esEstadoVigenciaValido: () => false,
    estadoACodigoVigencia: () => undefined,
    mensajeEstadoVigencia: () => "",
  }
  const modulos = {
    react: react.React,
    "react-dom": { flushSync: (fn) => fn() },
    "next/navigation": { useRouter: () => router, usePathname: () => router.pathname },
    "lucide-react": { Loader2: "Loader2" },
    "@tanstack/react-query": { useQueryClient: () => queryClient },
    sonner: { toast: { error: () => {}, success: () => {} } },
    "@/lib/api/auth": { authApi },
    "@/lib/api": api,
    "@/components/seguridad/permisos-actualizados-modal": { PermisosActualizadosModal: "PermisosActualizadosModal" },
    "@/components/cuenta/cambiar-contrasena-dialog": { CambiarContrasenaDialog: "CambiarContrasenaDialog" },
    "@/components/seguridad/vigencia-vencida-modal": { VigenciaVencidaModal: "VigenciaVencidaModal" },
    "@/components/escucha-cambios": {
      EVENTO_REVISAR_CUENTA: "escolar:revisar-cuenta",
      EVENTO_REVISAR_PERMISOS: "escolar:revisar-permisos",
    },
    "@/lib/codigo-verificacion": codigoVerificacion,
    "@/lib/navegacion": { RUTA_LOGIN: "/login", PANEL_CONTROL: { url: "/panel" } },
    "@/lib/sesion-bloqueada": {
      EVENTO_SESION_BLOQUEADA: "escolar:sesion-bloqueada",
      sesionBloqueada: () => null,
      marcarSesionBloqueada: () => {},
      limpiarSesionBloqueada: () => {},
    },
    "@/lib/vigencia": vigencia,
  }
  const { AuthProvider } = cargar("components/auth-provider.tsx", modulos, true)
  const props = [{ children: "contenido" }]
  let arbol = react.render(AuthProvider, props)
  react.slots[3] = false
  arbol = react.render(AuthProvider, props)

  function contexto() {
    const proveedor = elementos(arbol).find((elemento) =>
      typeof elemento.props?.value?.login === "function"
    )
    assert.ok(proveedor, "El provider debe exponer el contexto")
    return proveedor.props.value
  }

  function actualizar() {
    arbol = react.render(AuthProvider, props)
    return arbol
  }

  async function ejecutar(fn, ...args) {
    await fn(contexto(), ...args)
    actualizar()
  }

  return {
    ejecutar,
    contexto,
    actualizar,
    arbol: () => arbol,
    llamadas,
    persistidas,
    router,
  }
}
