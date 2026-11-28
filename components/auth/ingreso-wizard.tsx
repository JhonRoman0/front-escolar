"use client"

import { useState } from "react"
import Link from "next/link"
import { Loader2 } from "lucide-react"
import { toast } from "sonner"

import { LoginForm } from "@/components/form-login"
import { LayoutAcceso } from "@/components/shared/layout-acceso"
import { botonAcceso } from "@/components/shared/campo-texto-acceso"
import { PasoCodigo, useCuentaRegresiva } from "@/components/auth/paso-codigo"
import { SelectorRol } from "@/components/auth/selector-rol"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { cn } from "@/lib/utils"
import { useAuth } from "@/components/auth-provider"
import {
  authApi,
  ESTADOS_ROL_ASIGNADO,
  type DesafioDosFactor,
  type LoginResponse,
  type RolAsignadoSesion,
} from "@/lib/api/auth"
import { ApiError } from "@/lib/api"
import { codigoDeError, mensajeError, segundosDeEspera } from "@/lib/codigo-verificacion"

const DOS_FACTOR_VENCIDO = "DOS_FACTOR_VENCIDO"
const SELECCION_ROL_DESAFIO_INVALIDO = "SELECCION_ROL_DESAFIO_INVALIDO"
const DIAS_CONFIANZA = 7

const MENSAJES = {
  codigoEnviado: "Te enviamos un código a tu correo",
  codigoReenviado: "Te enviamos un nuevo código",
  verificacion: "No se pudo verificar el código",
  reenvio: "No se pudo reenviar el código",
  seleccion: "No se pudo seleccionar el rol",
  respuestaIncompleta: "No pudimos continuar con el ingreso. Vuelve a intentarlo.",
  seleccionIncompleta: "No se pudo iniciar la selección de rol. Vuelve a ingresar.",
  sinRolesDisponibles:
    "No tienes roles disponibles para ingresar. Comunícate con el administrador.",
  desafioSeleccionInvalido: "El desafío de selección de rol ya no es válido.",
  bienvenida: "¡Bienvenido!",
} as const

interface SeleccionRol {
  desafio: string
  roles: RolAsignadoSesion[]
}

export function IngresoWizard() {
  const { verificarDosFactor, seleccionarRol } = useAuth()
  const [desafio, setDesafio] = useState<DesafioDosFactor | null>(null)
  const [codigo, setCodigo] = useState("")
  const [recordar, setRecordar] = useState(false)
  const [segundos, setSegundos] = useState(0)
  const [verificando, setVerificando] = useState(false)
  const [reenviando, setReenviando] = useState(false)
  const [seleccion, setSeleccion] = useState<SeleccionRol | null>(null)
  const [idRolSeleccionado, setIdRolSeleccionado] = useState<number | null>(null)
  const [seleccionando, setSeleccionando] = useState(false)
  const procesando = verificando || reenviando || seleccionando

  useCuentaRegresiva(desafio !== null, segundos, setSegundos)

  function limpiarFlujo() {
    setDesafio(null)
    setCodigo("")
    setSegundos(0)
    setRecordar(false)
    setSeleccion(null)
    setIdRolSeleccionado(null)
  }

  function volverACredenciales() {
    if (procesando) return
    limpiarFlujo()
  }

  function abortarFlujo(mensaje: string) {
    toast.error(mensaje)
    limpiarFlujo()
  }

  function iniciarPasoCodigo(d: DesafioDosFactor) {
    setSeleccion(null)
    setIdRolSeleccionado(null)
    setDesafio(d)
    setCodigo("")
    setSegundos(d.segundosReenvio)
    toast.success(MENSAJES.codigoEnviado)
  }

  function iniciarSeleccion(resp: LoginResponse) {
    if (!resp.desafioSeleccionRol) {
      abortarFlujo(MENSAJES.seleccionIncompleta)
      return
    }

    const roles = resp.roles ?? []
    const disponibles = roles.filter(
      (rol) => rol.estado === ESTADOS_ROL_ASIGNADO.ACTIVO
    )

    if (disponibles.length === 0) {
      abortarFlujo(MENSAJES.sinRolesDisponibles)
      return
    }

    setDesafio(null)
    setCodigo("")
    setSegundos(0)
    setSeleccion({ desafio: resp.desafioSeleccionRol, roles })
    setIdRolSeleccionado(
      disponibles.length === 1 ? disponibles[0].idRol : null
    )
  }

  function atenderRespuesta(resp: LoginResponse) {
    if (resp.requiereDosFactor) {
      if (!resp.desafio) {
        abortarFlujo(MENSAJES.respuestaIncompleta)
        return
      }
      iniciarPasoCodigo({
        desafio: resp.desafio,
        correoEnmascarado: resp.correoEnmascarado ?? "tu correo",
        segundosReenvio: resp.segundosReenvio ?? 45,
        minutosCodigo: resp.minutosCodigo ?? 5,
      })
      return
    }

    if (resp.requiereSeleccionRol) {
      iniciarSeleccion(resp)
      return
    }

    if (!resp.usuario || !resp.permisos) {
      abortarFlujo(MENSAJES.respuestaIncompleta)
      return
    }

    toast.success(MENSAJES.bienvenida)
  }

  async function verificar() {
    if (!desafio || codigo.length !== 6 || verificando) return
    setVerificando(true)
    try {
      const resp = await verificarDosFactor(
        desafio.desafio,
        codigo,
        recordar
      )
      atenderRespuesta(resp)
    } catch (error) {
      const codigoError = codigoDeError(error)
      if (codigoError === DOS_FACTOR_VENCIDO || error instanceof ApiError) {
        const segundosEspera = segundosDeEspera(error)
        setSegundos(segundosEspera ?? 0)
      }
      toast.error(mensajeError(error, MENSAJES.verificacion))
    } finally {
      setVerificando(false)
    }
  }

  async function reenviar() {
    if (!desafio || reenviando || segundos > 0) return
    setReenviando(true)
    try {
      await authApi.reenviarDosFactor(desafio.desafio)
      setCodigo("")
      setSegundos(desafio.segundosReenvio)
      toast.success(MENSAJES.codigoReenviado)
    } catch (error) {
      toast.error(mensajeError(error, MENSAJES.reenvio))
    } finally {
      setReenviando(false)
    }
  }

  async function confirmarSeleccion() {
    if (!seleccion || idRolSeleccionado === null || seleccionando) return
    setSeleccionando(true)
    try {
      const resp = await seleccionarRol(seleccion.desafio, idRolSeleccionado)
      setSeleccion(null)
      setIdRolSeleccionado(null)
      atenderRespuesta(resp)
    } catch (error) {
      if (codigoDeError(error) === SELECCION_ROL_DESAFIO_INVALIDO) {
        abortarFlujo(mensajeError(error, MENSAJES.desafioSeleccionInvalido))
        return
      }
      toast.error(mensajeError(error, MENSAJES.seleccion))
    } finally {
      setSeleccionando(false)
    }
  }

  if (seleccion) {
    return (
      <LayoutAcceso
        titulo={<h1 className="text-display font-bold text-foreground">Selecciona tu rol</h1>}
        descripcion={
          <p className="text-descripcion font-semibold text-gris-descripcion">
            Elige el rol con el que deseas ingresar al sistema
          </p>
        }
        pie={
          <button
            type="button"
            className="text-mini text-muted-foreground hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
            disabled={procesando}
            onClick={volverACredenciales}
          >
            Volver al inicio de sesión
          </button>
        }
      >
        <div className="space-y-5">
          <SelectorRol
            roles={seleccion.roles}
            idRolSeleccionado={idRolSeleccionado}
            onSeleccionar={setIdRolSeleccionado}
            deshabilitado={seleccionando}
          />

          <Button
            type="button"
            size="lg"
            className={cn(botonAcceso)}
            disabled={idRolSeleccionado === null || seleccionando}
            onClick={confirmarSeleccion}
          >
            {seleccionando ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Ingresando...
              </>
            ) : (
              <>Ingresar</>
            )}
          </Button>
        </div>
      </LayoutAcceso>
    )
  }

  if (desafio) {
    return (
      <LayoutAcceso
        titulo="Verifica tu identidad"
        descripcion={`Ingresa el código de ${desafio.minutosCodigo} minutos enviado a ${desafio.correoEnmascarado}.`}
        pie={
          <button
            type="button"
            className="text-mini text-muted-foreground hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
            disabled={procesando}
            onClick={volverACredenciales}
          >
            Usar otra cuenta
          </button>
        }
      >
        <PasoCodigo
          codigo={codigo}
          onCodigo={setCodigo}
          onVerificar={verificar}
          verificando={verificando}
          segundos={segundos}
          onReenviar={reenviar}
          reenviando={reenviando}
        >
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            <Checkbox
              checked={recordar}
              onCheckedChange={(checked) => setRecordar(checked === true)}
              disabled={procesando}
            />
            Confiar en este dispositivo por {DIAS_CONFIANZA} días
          </label>
        </PasoCodigo>
      </LayoutAcceso>
    )
  }

  return (
    <LayoutAcceso
      titulo="Bienvenido de nuevo"
      descripcion="Ingresa tus credenciales para continuar."
      pie={
        <p className="text-mini text-muted-foreground">
          ¿No tienes una cuenta?{" "}
          <Link className="text-brand hover:underline" href="/registro">
            Regístrate aquí
          </Link>
        </p>
      }
    >
      <LoginForm onRespuesta={atenderRespuesta} />
    </LayoutAcceso>
  )
}
