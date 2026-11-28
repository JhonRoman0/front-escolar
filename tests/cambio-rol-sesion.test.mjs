import assert from "node:assert/strict"
import { test } from "node:test"

import {
  ApiError,
  cargar,
  crearReact,
  diferida,
  elementos,
  ESTADOS_ROL_ASIGNADO,
  permisos,
  porTipo,
  respuestaDirecta,
  usuario,
} from "./autenticacion-test-utils.mjs"

const CODIGO_TOKEN_OBSOLETO = "VIGENCIA_TOKEN_OBSOLETO"

function comparable(valor) {
  return JSON.parse(JSON.stringify(valor))
}

function permisosNuevos() {
  return permisos({
    idRol: 12,
    nombreRol: "APODERADO",
    vinculo: "APODERADO",
    modulos: [{
      idModulo: 2,
      modulo: "Portal",
      icono: null,
      permisos: [{
        idPermiso: 20,
        codigo: "PORTAL.VER",
        nombre: "Ver portal",
        accionesDisponibles: ["VER"],
        accionesConcedidas: ["VER"],
      }],
    }],
  })
}

function respuestaCambio(overrides = {}) {
  return respuestaDirecta({
    token: "token-nuevo",
    usuario: usuario({
      nombreRol: "APODERADO",
      roles: [{ idRol: 12, nombre: "Apoderado", accesoId: 1 }],
    }),
    permisos: permisosNuevos(),
    ...overrides,
  })
}

function crearCambioRolProvider(opciones = {}) {
  const react = crearReact()
  let contextoActual = 1
  const router = {
    pathname: opciones.ruta ?? "/panel",
    llamadas: [],
    replace(...args) {
      router.llamadas.push(args)
      router.pathname = args[0]
    },
  }
  const eventos = []
  const queryClient = {
    cancelQueries(...args) {
      eventos.push({ tipo: "cancel", contexto: contextoActual, args })
    },
    clear(...args) {
      eventos.push({ tipo: "clear", contexto: contextoActual, args })
    },
    invalidateQueries(...args) {
      eventos.push({ tipo: "invalidate", contexto: contextoActual, args })
    },
  }
  const persistidas = []
  const bloqueos = []
  const toasts = []
  const llamadas = { cambiarRol: [], meSesion: [], mePermisos: [], me: [], logout: [] }
  const sesionInicial = opciones.sesion ?? respuestaDirecta()
  let bloqueo = opciones.bloqueoInicial ?? null

  const authApi = {
    async cambiarRol(idRol) {
      llamadas.cambiarRol.push({ idRol, contexto: contextoActual })
      return opciones.cambiarRol
        ? opciones.cambiarRol(idRol, contextoActual)
        : respuestaCambio()
    },
    async meSesion() {
      llamadas.meSesion.push(contextoActual)
      return opciones.meSesion
        ? opciones.meSesion(contextoActual)
        : sesionInicial.usuario
    },
    async mePermisos() {
      llamadas.mePermisos.push(contextoActual)
      return opciones.mePermisos
        ? opciones.mePermisos(contextoActual)
        : sesionInicial.permisos
    },
    async me() {
      llamadas.me.push(contextoActual)
      return sesionInicial.usuario
    },
    async logout() {
      llamadas.logout.push(contextoActual)
      return opciones.logout ? opciones.logout() : undefined
    },
  }
  const api = {
    ApiError,
    getEsAdmin: () => false,
    getPermisos: () => sesionInicial.permisos,
    getPermisosHash: () => null,
    setEsAdmin: (valor) => persistidas.push(["esAdmin", valor]),
    setPermisos: (valor) => persistidas.push(["permisos", valor]),
    setPermisosHash: (valor) => persistidas.push(["hash", valor]),
    canonizarPermisos: (valor) => `${valor?.idRol}:${JSON.stringify(valor?.modulos ?? [])}`,
    cerrarSesionLocal: () => persistidas.push(["cerrar", contextoActual]),
    idContextoSesion: () => contextoActual,
    nuevoContextoSesion() {
      contextoActual += 1
      eventos.push({ tipo: "contexto", contexto: contextoActual })
      return contextoActual
    },
    esContextoActual: (contexto) => contexto === contextoActual,
  }
  const vigencia = {
    CODIGOS_VIGENCIA: {
      TOKEN_OBSOLETO: CODIGO_TOKEN_OBSOLETO,
      NO_DISPONIBLE: "VIGENCIA_NO_DISPONIBLE",
      CAMBIO_CONTRASENA: "CAMBIO_CONTRASENA_REQUERIDO",
    },
    MENSAJE_NO_DISPONIBLE: "No se pudo verificar la vigencia de su cuenta.",
    codigoVigenciaAEstado: () => undefined,
    esCodigoBloqueoSesion: () => true,
    esCodigoBloqueoVigencia: () => false,
    esCodigoSesionObsoleta: (codigo) =>
      codigo === CODIGO_TOKEN_OBSOLETO || codigo === "VIGENCIA_ROL_NO_DISPONIBLE",
    esEstadoVigenciaBloqueante: () => false,
    esEstadoVigenciaValido: () => false,
    estadoACodigoVigencia: () => undefined,
    mensajeEstadoVigencia: () => "",
  }
  const sesionBloqueada = {
    EVENTO_SESION_BLOQUEADA: "escolar:sesion-bloqueada",
    sesionBloqueada: () => bloqueo,
    marcarSesionBloqueada(detalle) {
      bloqueo = detalle
      bloqueos.push(detalle)
    },
    limpiarSesionBloqueada() {
      bloqueo = null
      bloqueos.push(null)
    },
  }
  const modulos = {
    react: react.React,
    "react-dom": { flushSync: (fn) => fn() },
    "next/navigation": { useRouter: () => router, usePathname: () => router.pathname },
    "lucide-react": { Loader2: "Loader2" },
    "@tanstack/react-query": { useQueryClient: () => queryClient },
    sonner: {
      toast: {
        error: (mensaje) => toasts.push(["error", mensaje]),
        success: (mensaje) => toasts.push(["success", mensaje]),
      },
    },
    "@/lib/api/auth": { authApi },
    "@/lib/api": api,
    "@/components/seguridad/permisos-actualizados-modal": { PermisosActualizadosModal: "PermisosActualizadosModal" },
    "@/components/cuenta/cambiar-contrasena-dialog": { CambiarContrasenaDialog: "CambiarContrasenaDialog" },
    "@/components/seguridad/vigencia-vencida-modal": { VigenciaVencidaModal: "VigenciaVencidaModal" },
    "@/components/escucha-cambios": {
      EVENTO_REVISAR_CUENTA: "escolar:revisar-cuenta",
      EVENTO_REVISAR_PERMISOS: "escolar:revisar-permisos",
    },
    "@/lib/codigo-verificacion": {
      codigoDeError: (error) => error?.body?.codigo,
      mensajeError: (error, respaldo) => error?.message ?? respaldo,
      segundosDeEspera: () => undefined,
    },
    "@/lib/navegacion": { RUTA_LOGIN: "/login", PANEL_CONTROL: { url: "/panel" } },
    "@/lib/sesion-bloqueada": sesionBloqueada,
    "@/lib/vigencia": vigencia,
  }
  const windowMock = {
    setTimeout: () => 1,
    clearTimeout: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => {},
    location: { pathname: router.pathname, replace: () => {} },
  }
  const { AuthProvider } = cargar("components/auth-provider.tsx", modulos, true, {
    window: windowMock,
  })
  const props = [{ children: "contenido" }]
  react.slots[0] = sesionInicial.usuario
  react.slots[1] = sesionInicial.permisos
  react.slots[2] = sesionInicial.esAdmin
  react.slots[3] = false
  react.slots[4] = false
  react.slots[5] = false
  react.slots[6] = { current: false }
  react.slots[7] = false
  react.slots[8] = null
  let arbol = react.render(AuthProvider, props)

  function actualizar() {
    arbol = react.render(AuthProvider, props)
    return arbol
  }

  function contexto() {
    actualizar()
    const proveedor = elementos(arbol).find((elemento) =>
      typeof elemento.props?.value?.cambiarRol === "function"
    )
    assert.ok(proveedor, "El provider debe exponer cambiarRol")
    return proveedor.props.value
  }

  async function ejecutar(fn, ...args) {
    try {
      await fn(contexto(), ...args)
    } finally {
      actualizar()
    }
  }

  async function ejecutarEfectos() {
    actualizar()
    react.pendientes.forEach((fn) => fn())
    await Promise.resolve()
    return actualizar()
  }

  return {
    ejecutar,
    contexto,
    contextoActual: () => contextoActual,
    ejecutarEfectos,
    arbol: () => arbol,
    llamadas,
    eventos,
    persistidas,
    bloqueos,
    toasts,
    router,
    sesionBloqueada,
  }
}

function crearApiFetch(responder) {
  const efectos = []
  let modulo
  modulo = cargar("lib/api.ts", {
    "@/lib/api/auth": {},
    "@/lib/sesion-bloqueada": {
      esCodigoBloqueoSesion: (codigo) => codigo === CODIGO_TOKEN_OBSOLETO,
      marcarSesionBloqueada: (detalle) => efectos.push(["bloqueo", detalle]),
      sesionBloqueada: () => null,
    },
    "@/lib/vigencia": {
      CODIGOS_VIGENCIA: { TOKEN_OBSOLETO: CODIGO_TOKEN_OBSOLETO },
      codigoVigenciaAEstado: () => undefined,
      esCodigoSesionObsoleta: (codigo) => codigo === CODIGO_TOKEN_OBSOLETO,
    },
    "@/lib/navegacion": { RUTA_LOGIN: "/login" },
  }, false, {
    process: { env: { NEXT_PUBLIC_API_URL: "http://api" } },
    window: {
      location: {
        replace: (ruta) => efectos.push(["replace", ruta]),
      },
    },
    localStorage: {
      getItem: () => null,
      setItem: (clave, valor) => efectos.push(["guardar", clave, valor]),
      removeItem: (clave) => efectos.push(["borrar", clave]),
    },
    fetch: async (...args) => {
      efectos.push(["fetch", args[0], modulo.idContextoSesion()])
      return responder()
    },
    FormData,
  })
  return {
    apiFetch: modulo.apiFetch,
    ApiError: modulo.ApiError,
    efectos,
    avanzarContexto() {
      return modulo.nuevoContextoSesion()
    },
  }
}

function respuestaFetch({ status = 200, body = {}, contentType = "application/json" } = {}) {
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: { get: () => contentType },
    json: async () => body,
    text: async () => JSON.stringify(body),
  }
}

function crearEscuchadorSSE() {
  const instancias = []
  const manejadores = new Map()
  const contexto = { valor: 1 }
  const windowMock = {
    addEventListener(tipo, fn) {
      if (!manejadores.has(tipo)) manejadores.set(tipo, [])
      manejadores.get(tipo).push(fn)
    },
    removeEventListener(tipo, fn) {
      const lista = manejadores.get(tipo) ?? []
      manejadores.set(tipo, lista.filter((actual) => actual !== fn))
    },
    setTimeout: () => 1,
    clearTimeout: () => {},
  }
  class EventSourceFalsa {
    static CLOSED = 2

    constructor(url, opciones) {
      this.url = url
      this.opciones = opciones
      this.readyState = 0
      this.oyentes = new Map()
      this.cerrada = false
      instancias.push(this)
    }

    addEventListener(tipo, fn) {
      this.oyentes.set(tipo, fn)
    }

    abrir() {
      this.readyState = 1
      this.onopen?.()
    }

    emitir(tipo, datos) {
      this.oyentes.get(tipo)?.({ data: JSON.stringify(datos) })
    }

    close() {
      this.cerrada = true
      this.readyState = EventSourceFalsa.CLOSED
    }
  }
  const modulo = cargar("lib/eventos.ts", {
    "@/lib/api": {
      ApiError,
      apiFetch: async () => ({ estadoVigencia: "VIGENTE" }),
      esContextoActual: (contextoEscuchado) => contextoEscuchado === contexto.valor,
      idContextoSesion: () => contexto.valor,
    },
    "@/lib/sesion-bloqueada": {
      EVENTO_SESION_BLOQUEADA: "escolar:sesion-bloqueada",
      sesionBloqueada: () => null,
    },
    "@/lib/vigencia": { esEstadoVigenciaBloqueante: () => false },
  }, false, {
    process: { env: { NEXT_PUBLIC_API_URL: "http://api" } },
    window: windowMock,
    EventSource: EventSourceFalsa,
  })
  return {
    escucharCambios: modulo.escucharCambios,
    instancias,
    contexto,
    despachar(tipo) {
      manejadores.get(tipo)?.forEach((fn) => fn({ type: tipo }))
    },
  }
}

function crearEscuchaCambiosComponente() {
  const react = crearReact()
  const contexto = { valor: 1 }
  const oyentes = []
  const invalidaciones = []
  const eventos = []
  class EventoFalso {
    constructor(tipo) {
      this.type = tipo
    }
  }
  let queryClient = {
    invalidateQueries(...args) {
      invalidaciones.push({ contexto: contexto.valor, args })
    },
  }
  const windowMock = {
    setTimeout(fn, milisegundos) {
      eventos.push(["setTimeout", milisegundos])
      fn()
      return 1
    },
    clearTimeout: () => {},
    dispatchEvent(evento) {
      eventos.push(["dispatch", evento.type])
    },
    addEventListener: () => {},
    removeEventListener: () => {},
    Event: EventoFalso,
  }
  const modulos = {
    react: react.React,
    "@tanstack/react-query": { useQueryClient: () => queryClient },
    "@/lib/eventos": {
      escucharCambios(oyente) {
        oyentes.push(oyente)
        return () => eventos.push(["detener"])
      },
    },
    "@/lib/api": {
      esContextoActual: (contextoEscuchado) => contextoEscuchado === contexto.valor,
      idContextoSesion: () => contexto.valor,
    },
    "@/lib/api/auth": { CLAVE_DISPOSITIVOS: ["mis-dispositivos"] },
  }
  const { EscuchaCambios } = cargar("components/escucha-cambios.tsx", modulos, false, {
    window: windowMock,
    Event: EventoFalso,
  })

  function montar() {
    react.render(EscuchaCambios, [])
    react.pendientes.forEach((fn) => fn())
    return oyentes.at(-1)
  }

  react.render(EscuchaCambios, [])
  montar()
  return {
    oyentes,
    invalidaciones,
    eventos,
    contexto,
    remontar() {
      queryClient = {
        invalidateQueries(...args) {
          invalidaciones.push({ contexto: contexto.valor, args })
        },
      }
      return montar()
    },
  }
}

test("cambio exitoso renueva permisos, contexto y panel tras cancelar y limpiar caché", async () => {
  const provider = crearCambioRolProvider()
  const promesa = provider.contexto().cambiarRol(12)

  assert.equal(provider.contexto().cambiandoRol, true)
  const respuesta = await promesa
  await provider.ejecutarEfectos()

  assert.deepEqual(provider.llamadas.cambiarRol, [{ idRol: 12, contexto: 2 }])
  assert.equal(provider.contextoActual(), 2)
  assert.deepEqual(provider.eventos.map((evento) => evento.tipo), ["contexto", "cancel", "clear"])
  assert.ok(provider.persistidas.some(([clave, valor]) =>
    clave === "permisos" && valor.idRol === 12 && valor.vinculo === "APODERADO"
  ))
  assert.ok(provider.persistidas.some(([clave]) => clave === "hash"))
  assert.deepEqual(provider.router.llamadas, [["/panel"]])
  assert.equal(respuesta.permisos.idRol, 12)
  assert.equal(provider.contexto().cambiandoRol, false)
})

test("roles protegidos y confirmación quedan suspendidos durante la transición", () => {
  const consultas = []
  let cambiandoRol = true
  const { useRolesSesion } = cargar("hooks/use-roles-sesion.ts", {
    "@tanstack/react-query": {
      useQuery(opciones) {
        consultas.push({ enabled: opciones.enabled })
        return {
          data: [{ idRol: 11, nombre: "Docente", estado: ESTADOS_ROL_ASIGNADO.ACTIVO }],
          refetch: () => {},
          isPending: false,
          isError: false,
          isFetching: false,
        }
      },
    },
    "@/components/auth-provider": {
      useAuth: () => ({ usuario: usuario(), cambiandoRol }),
    },
    "@/lib/api/auth": {
      authApi: { rolesSesion: async () => [] },
      ESTADOS_ROL_ASIGNADO,
    },
  })

  useRolesSesion(11)
  assert.deepEqual(consultas, [{ enabled: false }])
  cambiandoRol = false
  useRolesSesion(11)
  assert.deepEqual(consultas, [{ enabled: false }, { enabled: true }])

  const react = crearReact()
  const modulos = {
    react: react.React,
    "lucide-react": { Loader2: "Loader2" },
    "@/components/auth-provider": {
      useAuth: () => ({
        rolActivo: { idRol: 11, nombreRol: "DOCENTE" },
        cambiarRol: async () => {},
        cambiandoRol: true,
      }),
    },
    "@/components/auth/selector-rol": { SelectorRol: "SelectorRol" },
    "@/components/shared/boton-guardar": { BotonGuardar: "BotonGuardar" },
    "@/components/ui/button": { Button: "Button" },
    "@/components/ui/dialog": {
      Dialog: "Dialog",
      DialogContent: "DialogContent",
      DialogDescription: "DialogDescription",
      DialogFooter: "DialogFooter",
      DialogHeader: "DialogHeader",
      DialogTitle: "DialogTitle",
      DialogTrigger: "DialogTrigger",
    },
    "@/lib/api/auth": { ESTADOS_ROL_ASIGNADO },
    "@/hooks/use-roles-sesion": {
      useRolesSesion: () => ({
        roles: [{ idRol: 11, nombre: "Docente", estado: ESTADOS_ROL_ASIGNADO.ACTIVO }],
        consulta: { isPending: false, isError: false, isFetching: false },
        refetch: () => {},
      }),
    },
  }
  const { CambiarRolDialog } = cargar("components/cuenta/cambiar-rol-dialog.tsx", modulos, true)
  const arbol = react.render(CambiarRolDialog, [{ open: true }])

  assert.equal(porTipo(arbol, "SelectorRol")[0].props.deshabilitado, true)
  assert.equal(porTipo(arbol, "BotonGuardar")[0].props.disabled, true)
})

test("SSE se desconecta al bloquear la sesión y se abre una nueva suscripción", () => {
  const sse = crearEscuchadorSSE()
  const cambiosViejos = []
  const cambiosNuevos = []
  const detenerViejo = sse.escucharCambios({
    onCambios: (modulos) => cambiosViejos.push(modulos),
    onReconectado: () => {},
  })
  sse.instancias[0].abrir()
  sse.instancias[0].emitir("cambios", { modulos: ["asistencias"] })

  sse.despachar("escolar:sesion-bloqueada")
  assert.equal(sse.instancias[0].cerrada, true)

  sse.contexto.valor = 2
  const detenerNuevo = sse.escucharCambios({
    onCambios: (modulos) => cambiosNuevos.push(modulos),
    onReconectado: () => {},
  })
  sse.instancias[1].abrir()
  sse.instancias[1].emitir("cambios", { modulos: ["roles"] })

  assert.deepEqual(comparable(cambiosViejos), [["asistencias"]])
  assert.deepEqual(comparable(cambiosNuevos), [["roles"]])
  assert.equal(sse.instancias[1].url, "http://api/eventos")
  assert.equal(sse.instancias[1].opciones.withCredentials, true)
  detenerViejo()
  detenerNuevo()
})

test("avisos SSE del contexto anterior no recargan datos de la sesión nueva", () => {
  const escucha = crearEscuchaCambiosComponente()

  escucha.oyentes[0].onCambios(["asistencias"])
  assert.equal(escucha.invalidaciones.length, 1)

  escucha.contexto.valor = 2
  escucha.oyentes[0].onCambios(["usuarios"])
  assert.equal(escucha.invalidaciones.length, 1)

  const oyenteNuevo = escucha.remontar()
  oyenteNuevo.onCambios(["roles"])
  assert.equal(escucha.invalidaciones.length, 2)
  assert.equal(escucha.invalidaciones.at(-1).contexto, 2)
})

test("respuestas tardías del contexto anterior no cierran sesión ni marcan bloqueo", async () => {
  const pendiente = diferida()
  const api = crearApiFetch(() => pendiente.promise)
  const promesa = api.apiFetch("/auth/me")
  api.avanzarContexto()
  pendiente.resolve(respuestaFetch({ status: 200, body: { idUsuario: 1 } }))
  const datos = await promesa

  assert.deepEqual(datos, { idUsuario: 1 })
  assert.deepEqual(api.efectos, [["fetch", "http://api/auth/me", 0]])

  const pendiente401 = diferida()
  const api401 = crearApiFetch(() => pendiente401.promise)
  const promesa401 = api401.apiFetch("/auth/me")
  api401.avanzarContexto()
  pendiente401.resolve(respuestaFetch({ status: 401 }))
  const error401 = await promesa401.then(() => null, (error) => error)

  assert.ok(error401 instanceof api401.ApiError)
  assert.deepEqual(api401.efectos, [["fetch", "http://api/auth/me", 0]])

  const pendienteObsoleto = diferida()
  const apiObsoleto = crearApiFetch(() => pendienteObsoleto.promise)
  const promesaObsoleto = apiObsoleto.apiFetch("/auth/permisos")
  apiObsoleto.avanzarContexto()
  pendienteObsoleto.resolve(respuestaFetch({
    status: 403,
    body: { codigo: CODIGO_TOKEN_OBSOLETO, mensaje: "Token obsoleto" },
  }))
  const errorObsoleto = await promesaObsoleto.then(() => null, (error) => error)

  assert.ok(errorObsoleto instanceof apiObsoleto.ApiError)
  assert.deepEqual(apiObsoleto.efectos, [["fetch", "http://api/auth/permisos", 0]])
})

test("fallo del cambio restaura la sesión anterior solo si sigue siendo válida", async () => {
  const provider = crearCambioRolProvider({
    cambiarRol: async () => {
      throw new Error("No se pudo cambiar de rol")
    },
    meSesion: async () => usuario(),
    mePermisos: async () => permisos(),
  })

  await assert.rejects(
    () => provider.ejecutar((ctx) => ctx.cambiarRol(12)),
    /No se pudo cambiar de rol/
  )

  assert.deepEqual(provider.eventos.map((evento) => evento.tipo), [
    "contexto",
    "cancel",
    "cancel",
    "invalidate",
  ])
  assert.ok(provider.persistidas.some(([clave, valor]) =>
    clave === "permisos" && valor.idRol === 11
  ))
  assert.deepEqual(provider.router.llamadas, [])
  assert.deepEqual(provider.toasts, [["error", "No se pudo cambiar de rol"]])
})

test("fallo de red tras aplicar el cambio no restaura los permisos anteriores", async () => {
  const provider = crearCambioRolProvider({
    cambiarRol: async () => {
      throw new Error("Sin conexión")
    },
    meSesion: async () => usuario({ nombreRol: "APODERADO" }),
    mePermisos: async () => permisosNuevos(),
  })

  await assert.rejects(
    () => provider.ejecutar((ctx) => ctx.cambiarRol(12)),
    /Sin conexión/
  )

  assert.equal(provider.persistidas.some(([clave]) => clave === "permisos"), false)
  assert.equal(provider.eventos.some((evento) => evento.tipo === "invalidate"), false)
  assert.equal(provider.bloqueos.at(-1)?.codigo, CODIGO_TOKEN_OBSOLETO)
  assert.deepEqual(provider.router.llamadas, [])
})

test("cierre de sesión durante la transición impide aplicar la respuesta tardía", async () => {
  const cambio = diferida()
  const provider = crearCambioRolProvider({ cambiarRol: () => cambio.promise })

  const promesa = provider.ejecutar((ctx) => ctx.cambiarRol(12))
  provider.ejecutar((ctx) => ctx.logout())
  cambio.resolve(respuestaCambio())
  await assert.rejects(() => promesa, /La sesión cambió mientras se procesaba el rol/)

  assert.equal(provider.contextoActual(), 3)
  assert.equal(provider.contexto().usuario, null)
  assert.deepEqual(provider.router.llamadas.at(-1), ["/login"])
  assert.equal(provider.llamadas.logout.length, 1)
  assert.equal(provider.persistidas.some(([clave, valor]) =>
    clave === "permisos" && valor.idRol === 12
  ), false)
})

test("cambios simultáneos se rechazan sin enviar una segunda solicitud", async () => {
  const cambio = diferida()
  const provider = crearCambioRolProvider({ cambiarRol: () => cambio.promise })

  const primera = provider.contexto().cambiarRol(12)
  await assert.rejects(
    () => provider.contexto().cambiarRol(13),
    /Ya hay un cambio de rol en curso/
  )
  cambio.resolve(respuestaCambio())
  await primera
  await provider.ejecutarEfectos()

  assert.deepEqual(provider.llamadas.cambiarRol, [{ idRol: 12, contexto: 2 }])
  assert.equal(provider.contexto().cambiandoRol, false)
})

test("respuestas incompletas del cambio de rol no limpian caché ni cambian permisos", async () => {
  const provider = crearCambioRolProvider({
    cambiarRol: async () => respuestaCambio({ permisos: null }),
    meSesion: async () => usuario(),
    mePermisos: async () => permisos(),
  })

  await assert.rejects(
    () => provider.ejecutar((ctx) => ctx.cambiarRol(12)),
    /No se pudo cambiar de rol. Vuelve a intentarlo./
  )

  assert.equal(provider.eventos.some((evento) => evento.tipo === "clear"), false)
  assert.ok(provider.eventos.some((evento) => evento.tipo === "invalidate"))
  assert.ok(provider.persistidas.some(([clave, valor]) =>
    clave === "permisos" && valor.idRol === 11
  ))
  assert.equal(provider.persistidas.some(([clave, valor]) =>
    clave === "permisos" && valor.idRol === 12
  ), false)
})
