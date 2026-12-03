"use client"

import { useEffect, useState } from "react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import type { UsuarioResponse } from "@/lib/api/auth"
import { formatearFecha } from "@/lib/fechas"
import type { DetalleSesionBloqueada } from "@/lib/sesion-bloqueada"
import { CODIGOS_VIGENCIA, TEXTO_SIN_FIN, tituloBloqueoVigencia } from "@/lib/vigencia"

const SEGUNDOS_CUENTA_REGRESIVA = 5

/** Motivo de cierre de sesión que llega del backend (ver MotivoCierreSesion). */
export const MOTIVO_CIERRE = {
  PERMISOS: "PERMISOS",
  ROLES: "ROLES",
  CAMBIO_ROL: "CAMBIO_ROL",
} as const

export interface AvisoCierre {
  titulo: string
  mensaje: string
}

/** Título y mensaje según por qué se cierra la sesión. */
export function avisoCierre(
  detalle: DetalleSesionBloqueada,
  usuario: UsuarioResponse | null
): AvisoCierre {
  switch (detalle.codigo) {
    case CODIGOS_VIGENCIA.DISPOSITIVO_QUITADO:
      return {
        titulo: "Se cerró la sesión en este navegador",
        mensaje: "Este dispositivo se quitó de tu cuenta desde Mi cuenta.",
      }
    case CODIGOS_VIGENCIA.ROL_NO_DISPONIBLE:
      return detalle.motivo === "SUSPENDIDO"
        ? {
            titulo: "Tu rol fue suspendido",
            mensaje: "No podrás ingresar con este rol mientras dure la suspensión.",
          }
        : {
            titulo: "Tu rol ya no está disponible",
            mensaje: "El rol con el que ingresaste fue desactivado.",
          }
    case CODIGOS_VIGENCIA.VENCIDA:
    case CODIGOS_VIGENCIA.NO_INICIADA: {
      const inicio = detalle.fechaInicio ?? usuario?.fechaInicioVigencia
      const fin = detalle.fechaFin ?? usuario?.fechaFinVigencia
      const periodo = inicio
        ? ` Periodo: ${formatearFecha(inicio)} – ${fin ? formatearFecha(fin) : TEXTO_SIN_FIN}.`
        : ""
      return {
        titulo: tituloBloqueoVigencia(detalle.codigo, detalle.estado),
        mensaje: `${detalle.mensaje}${periodo}`,
      }
    }
  }
  switch (detalle.motivo) {
    case MOTIVO_CIERRE.PERMISOS:
      return {
        titulo: "Tus permisos fueron actualizados",
        mensaje: "Un administrador cambió los accesos de tu rol.",
      }
    case MOTIVO_CIERRE.ROLES:
      return {
        titulo: "Tus roles fueron actualizados",
        mensaje: "Un administrador cambió los roles de tu cuenta.",
      }
    case MOTIVO_CIERRE.CAMBIO_ROL:
      return {
        titulo: "Cambiaste de rol en otro lugar",
        mensaje: "Ingresaste con otro rol desde otro navegador o dispositivo.",
      }
    default:
      return {
        titulo: "Tu sesión quedó desactualizada",
        mensaje: "Tu cuenta cambió mientras estabas conectado.",
      }
  }
}

interface SesionCerradaModalProps {
  aviso: AvisoCierre
  onCerrarSesion: () => void
}

// Modal bloqueante: no tiene botón de cierre, no se cierra con Escape ni con
// clic fuera (onOpenChange indefinido) y atrapa el foco, así que la aplicación
// de fondo queda inaccesible hasta que se cierra la sesión.
export function SesionCerradaModal({ aviso, onCerrarSesion }: SesionCerradaModalProps) {
  const [segundos, setSegundos] = useState(SEGUNDOS_CUENTA_REGRESIVA)

  useEffect(() => {
    const id = window.setInterval(() => setSegundos((s) => Math.max(0, s - 1)), 1000)
    return () => window.clearInterval(id)
  }, [])

  useEffect(() => {
    if (segundos === 0) onCerrarSesion()
  }, [segundos, onCerrarSesion])

  return (
    <Dialog open onOpenChange={undefined}>
      <DialogContent showCloseButton={false} className="sm:max-w-md">
        <DialogHeader className="text-center">
          <DialogTitle className="text-encabezado font-semibold">{aviso.titulo}</DialogTitle>
          <DialogDescription>
            {aviso.mensaje} Por seguridad, tu sesión se cerrará para aplicar los cambios.
          </DialogDescription>
        </DialogHeader>
        <p
          aria-live="polite"
          className="text-center text-pequeno font-medium text-muted-foreground"
        >
          Cerrando sesión en {segundos} {segundos === 1 ? "segundo" : "segundos"}…
        </p>
        <DialogFooter className="sticky bottom-0 z-10 bg-muted sm:justify-center">
          <Button onClick={onCerrarSesion}>Cerrar sesión ahora</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
