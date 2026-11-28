import assert from "node:assert/strict"
import { test } from "node:test"

import {
  ApiError,
  cargar,
  crearProvider,
  crearReact,
  crearWizard,
  diferida,
  ESTADOS_ROL_ASIGNADO,
  porTipo,
  respuestaDirecta,
  respuestaDosFactor,
  respuestaSeleccion,
  rolesSeleccion,
  texto,
  usuario,
} from "./autenticacion-test-utils.mjs"

test("authApi envía credenciales, desafíos y omite logout en pasos previos a la sesión", async () => {
  const peticiones = []
  const apiFetch = async (endpoint, options) => {
    peticiones.push([endpoint, options])
    return { token: null }
  }
  const { authApi } = cargar("lib/api/auth.ts", { "@/lib/api": { apiFetch } })

  await authApi.login({ codigo: "DOC001", contraseña: "secreto" })
  await authApi.verificarDosFactor("desafio-2fa", "123456", true)
  await authApi.reenviarDosFactor("desafio-2fa")
  await authApi.seleccionarRol("desafio-seleccion", 11)

  assert.equal(peticiones[0][0], "/auth/login")
  assert.equal(peticiones[0][1].skipLogout, true)
  assert.equal(JSON.parse(peticiones[0][1].body).codigo, "DOC001")
  assert.equal(peticiones[1][0], "/auth/2fa/verificar")
  assert.deepEqual(JSON.parse(peticiones[1][1].body), {
    desafio: "desafio-2fa",
    codigo: "123456",
    recordar: true,
  })
  assert.equal(peticiones[1][1].skipLogout, true)
  assert.equal(peticiones[2][0], "/auth/2fa/reenviar")
  assert.deepEqual(JSON.parse(peticiones[2][1].body), { desafio: "desafio-2fa" })
  assert.equal(peticiones[3][0], "/auth/seleccion-rol")
  assert.deepEqual(JSON.parse(peticiones[3][1].body), {
    desafio: "desafio-seleccion",
    idRol: 11,
  })
  assert.equal(peticiones[3][1].skipLogout, true)
})

test("ingreso directo con un único rol activo muestra bienvenida sin selector", () => {
  const wizard = crearWizard()
  const estado = wizard.responder(respuestaDirecta())

  assert.equal(estado.credenciales, true)
  assert.equal(estado.seleccion, false)
  assert.equal(estado.codigo, false)
  assert.deepEqual(wizard.toast.exitos, ["¡Bienvenido!"])
})

test("2FA exitoso conduce al selector y preselecciona el único rol disponible", async () => {
  const wizard = crearWizard({ verificar: async () => respuestaSeleccion() })
  wizard.responder(respuestaDosFactor())
  wizard.ponerCodigo("123456")
  const estado = await wizard.verificar()

  assert.deepEqual(wizard.llamadas.verificar, [["desafio-2fa", "123456", false]])
  assert.equal(estado.seleccion, true)
  assert.equal(estado.selector.idRolSeleccionado, 11)
  assert.deepEqual(estado.selector.roles.map((rol) => rol.idRol), [11, 12, 13])
  assert.deepEqual(wizard.toast.exitos, ["Te enviamos un código a tu correo"])
})

test("dispositivo de confianza viaja en la verificación y el reenvío conserva el desafío", async () => {
  const wizard = crearWizard({
    reenviar: async (desafio) => ({ desafio }),
  })
  wizard.responder({
    ...respuestaDosFactor(),
    segundosReenvio: 0,
  })
  wizard.ponerCodigo("123456")
  wizard.confiarDispositivo()
  await wizard.verificar()
  assert.deepEqual(wizard.llamadas.verificar, [["desafio-2fa", "123456", true]])

  const otro = crearWizard({ reenviar: async (desafio) => ({ desafio }) })
  otro.responder({ ...respuestaDosFactor(), segundosReenvio: 0 })
  otro.ponerCodigo("123456")
  const trasReenviar = await otro.reenviar()

  assert.deepEqual(otro.llamadas.reenviar, ["desafio-2fa"])
  assert.equal(trasReenviar.codigo, true)
  assert.equal(trasReenviar.paso.codigo, "")
  assert.equal(trasReenviar.paso.segundos, 0)
  assert.ok(otro.toast.exitos.includes("Te enviamos un nuevo código"))
})

test("roles suspendidos e inactivos se muestran pero no se pueden seleccionar", () => {
  const react = crearReact()
  const modulos = {
    react: react.React,
    "lucide-react": { Lock: "Lock" },
    "@/components/ui/badge": { Badge: "Badge" },
    "@/components/ui/radio-group": { RadioGroup: "RadioGroup", RadioGroupItem: "RadioGroupItem" },
    "@/lib/api/auth": { ESTADOS_ROL_ASIGNADO },
  }
  const { SelectorRol } = cargar("components/auth/selector-rol.tsx", modulos, true)
  const arbol = react.render(SelectorRol, [{
    roles: rolesSeleccion(),
    idRolSeleccionado: 11,
    onSeleccionar: () => {},
  }])
  const opciones = porTipo(arbol, "RadioGroupItem")
  const valores = opciones.map((opcion) => opcion.props.value)

  assert.deepEqual(valores, ["11", "12", "13"])
  assert.deepEqual(opciones.map((opcion) => opcion.props.disabled), [false, true, true])
  assert.equal(texto(opciones[1]).includes("Suspendido"), true)
  assert.equal(texto(opciones[2]).includes("Inactivo"), true)
})

test("respuestas incompletas vuelven al inicio con un mensaje claro", () => {
  const sinDesafio = crearWizard()
  const primero = sinDesafio.responder({ requiereDosFactor: true })
  assert.equal(primero.credenciales, true)
  assert.deepEqual(sinDesafio.toast.errores, ["No pudimos continuar con el ingreso. Vuelve a intentarlo."])

  const sinSeleccion = crearWizard()
  const segundo = sinSeleccion.responder({
    requiereSeleccionRol: true,
    desafioSeleccionRol: null,
    roles: rolesSeleccion(),
  })
  assert.equal(segundo.credenciales, true)
  assert.deepEqual(sinSeleccion.toast.errores, [
    "No se pudo iniciar la selección de rol. Vuelve a ingresar.",
  ])

  const sinSesion = crearWizard()
  const tercero = sinSesion.responder({
    token: null,
    usuario: null,
    permisos: null,
    esAdmin: false,
  })
  assert.equal(tercero.credenciales, true)
  assert.deepEqual(sinSesion.toast.errores, ["No pudimos continuar con el ingreso. Vuelve a intentarlo."])
})

test("desafío de selección inválido y código 2FA vencido se tratan sin abrir sesión", async () => {
  const seleccion = crearWizard({
    seleccionar: async () => {
      throw new ApiError("El desafío de selección de rol ya no es válido.", 400, {
        codigo: "SELECCION_ROL_DESAFIO_INVALIDO",
      })
    },
  })
  seleccion.responder(respuestaSeleccion())
  const trasFallo = await seleccion.confirmar()

  assert.equal(trasFallo.credenciales, true)
  assert.deepEqual(seleccion.toast.errores, ["El desafío de selección de rol ya no es válido."])

  const codigo = crearWizard({
    verificar: async () => {
      throw new ApiError("El código venció.", 429, {
        codigo: "DOS_FACTOR_VENCIDO",
        segundosRestantes: 12,
      })
    },
  })
  codigo.responder(respuestaDosFactor())
  codigo.ponerCodigo("123456")
  const trasVencimiento = await codigo.verificar()

  assert.equal(trasVencimiento.codigo, true)
  assert.equal(trasVencimiento.paso.segundos, 12)
  assert.deepEqual(codigo.toast.errores, ["El código venció."])
})

test("un error de red no descarta un desafío válido y permite reintentar", async () => {
  let verificaciones = 0
  const wizard = crearWizard({
    verificar: async () => {
      verificaciones++
      if (verificaciones === 1) throw new Error("Sin conexión")
      return respuestaSeleccion()
    },
  })
  wizard.responder(respuestaDosFactor())
  wizard.ponerCodigo("123456")
  const trasFallo = await wizard.verificar()

  assert.equal(trasFallo.codigo, true)
  assert.equal(trasFallo.paso.codigo, "123456")
  assert.deepEqual(wizard.toast.errores, ["Sin conexión"])

  const trasReintento = await wizard.verificar()
  assert.equal(verificaciones, 2)
  assert.equal(trasReintento.seleccion, true)

  let selecciones = 0
  const seleccion = crearWizard({
    seleccionar: async () => {
      selecciones++
      if (selecciones === 1) throw new Error("Sin conexión")
      return respuestaDirecta()
    },
  })
  seleccion.responder(respuestaSeleccion())
  const seleccionTrasFallo = await seleccion.confirmar()
  assert.equal(seleccionTrasFallo.seleccion, true)
  assert.equal(seleccionTrasFallo.selector.idRolSeleccionado, 11)
  await seleccion.confirmar()
  assert.equal(selecciones, 2)
})

test("regreso al login, selector cargando y botones deshabilitados evitan solicitudes duplicadas", async () => {
  const verificacion = diferida()
  const wizard = crearWizard({ verificar: () => verificacion.promise })
  wizard.responder(respuestaDosFactor())
  wizard.ponerCodigo("123456")
  const primera = wizard.verificar()
  const segunda = wizard.verificar()
  assert.equal(wizard.estadoActual().volverDeshabilitado, true)
  verificacion.resolve(respuestaDirecta())
  await Promise.all([primera, segunda])
  assert.equal(wizard.llamadas.verificar.length, 1)
  assert.equal(wizard.estadoActual().volverDeshabilitado, false)
  wizard.volver()
  assert.equal(wizard.estadoActual().credenciales, true)

  const seleccionPendiente = diferida()
  const seleccion = crearWizard({ seleccionar: () => seleccionPendiente.promise })
  seleccion.responder(respuestaSeleccion())
  const primeraSeleccion = seleccion.confirmar()
  const segundaSeleccion = seleccion.confirmar()
  assert.equal(seleccion.estadoActual().volverDeshabilitado, true)
  seleccionPendiente.resolve(respuestaDirecta())
  await Promise.all([primeraSeleccion, segundaSeleccion])
  assert.equal(seleccion.llamadas.seleccionar.length, 1)

  const estadoFinal = seleccion.estadoActual()
  assert.equal(estadoFinal.seleccion, true)
  assert.equal(estadoFinal.selector.deshabilitado, true)
  assert.equal(estadoFinal.volverDeshabilitado, true)

  const incompleta = crearWizard({
    seleccionar: async () => ({
      token: null,
      usuario: null,
      permisos: null,
      esAdmin: false,
    }),
  })
  incompleta.responder(respuestaSeleccion())
  const trasIncompleta = await incompleta.confirmar()
  assert.equal(trasIncompleta.credenciales, true)
  assert.equal(trasIncompleta.seleccion, false)
  assert.ok(
    incompleta.toast.errores.includes("No pudimos continuar con el ingreso. Vuelve a intentarlo.")
  )
})

test("el provider no abre sesión hasta que la respuesta final trae usuario y permisos", async () => {
  const provider = crearProvider({
    login: async () => respuestaDosFactor(),
    verificar: async () => respuestaSeleccion(),
  })

  await provider.ejecutar((ctx) => ctx.login({ codigo: "DOC001", contraseña: "secreto" }))
  assert.equal(provider.persistidas.length, 0)
  assert.deepEqual(provider.router.llamadas, [])

  await provider.ejecutar((ctx) => ctx.verificarDosFactor("desafio-2fa", "123456", true))
  assert.deepEqual(provider.llamadas.verificar, [["desafio-2fa", "123456", true]])

  await provider.ejecutar((ctx) => ctx.seleccionarRol("desafio-seleccion", 11))
  assert.deepEqual(provider.llamadas.seleccionar, [["desafio-seleccion", 11]])
  assert.ok(provider.persistidas.some(([clave]) => clave === "permisos"))
  assert.deepEqual(provider.router.llamadas, [["/panel"]])
})

test("el selector directo abre sesión y conserva el cambio obligatorio de contraseña", async () => {
  const provider = crearProvider({
    login: async () => respuestaDirecta({
      usuario: usuario({ debeCambiarContrasena: true }),
    }),
  })

  await provider.ejecutar((ctx) => ctx.login({ codigo: "DOC001", contraseña: "secreto" }))
  const dialogo = porTipo(provider.arbol(), "CambiarContrasenaDialog")[0]

  assert.deepEqual(provider.router.llamadas, [["/panel"]])
  assert.ok(dialogo, "Debe mostrarse el diálogo obligatorio")
  assert.equal(dialogo.props.obligatorio, true)
})
