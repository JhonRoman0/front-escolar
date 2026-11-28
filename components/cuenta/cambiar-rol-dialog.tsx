"use client"

import { useEffect, useState, type FormEvent } from "react"
import { Loader2 } from "lucide-react"

import { useAuth } from "@/components/auth-provider"
import { SelectorRol } from "@/components/auth/selector-rol"
import { BotonGuardar } from "@/components/shared/boton-guardar"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { ESTADOS_ROL_ASIGNADO } from "@/lib/api/auth"
import { useRolesSesion } from "@/hooks/use-roles-sesion"

interface CambiarRolDialogProps {
  open: boolean
  onOpenChange?: (open: boolean) => void
}

export function CambiarRolDialog({
  open,
  onOpenChange,
}: CambiarRolDialogProps) {
  const { rolActivo, cambiarRol, cambiandoRol } = useAuth()
  const idRolActual = rolActivo?.idRol ?? null
  const { roles, consulta, refetch } = useRolesSesion(idRolActual)
  const [idRolSeleccionado, setIdRolSeleccionado] = useState<number | null>(null)

  useEffect(() => {
    if (!open) return
    void refetch()
    Promise.resolve().then(() => setIdRolSeleccionado(idRolActual ?? null))
  }, [open, idRolActual, refetch])

  function handleOpenChange(siguiente: boolean) {
    if (!siguiente) setIdRolSeleccionado(null)
    onOpenChange?.(siguiente)
  }

  const seleccionActiva = roles.some(
    (rol) =>
      rol.idRol === idRolSeleccionado &&
      rol.estado === ESTADOS_ROL_ASIGNADO.ACTIVO
  )
  const faltanDatos =
    idRolActual === null ||
    idRolSeleccionado === null ||
    !seleccionActiva ||
    roles.length === 0 ||
    consulta.isPending ||
    consulta.isError
  const mismoRol = idRolSeleccionado === idRolActual
  const confirmacionDeshabilitada =
    faltanDatos || mismoRol || consulta.isFetching || cambiandoRol

  async function onSubmit(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (idRolSeleccionado === null || confirmacionDeshabilitada) return
    try {
      await cambiarRol(idRolSeleccionado)
      onOpenChange?.(false)
    } catch {
      return
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold tracking-tight">
            Cambiar de rol
          </DialogTitle>
          <DialogDescription>
            Elige el rol con el que deseas continuar en esta sesión.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4">
          {consulta.isPending ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              Cargando roles disponibles...
            </div>
          ) : consulta.isError ? (
            <div className="space-y-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3">
              <p className="text-sm text-destructive">
                No se pudieron cargar tus roles disponibles.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void refetch()}
              >
                Reintentar
              </Button>
            </div>
          ) : roles.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No tienes roles disponibles para cambiar.
            </p>
          ) : (
            <SelectorRol
              roles={roles}
              idRolSeleccionado={idRolSeleccionado}
              onSeleccionar={setIdRolSeleccionado}
              idRolActual={idRolActual}
              deshabilitado={cambiandoRol}
            />
          )}

          <p className="text-xs text-muted-foreground">
            Al cambiar de rol, las demás sesiones abiertas con tu cuenta dejarán
            de ser válidas.
          </p>

          <DialogFooter>
            <DialogTrigger render={<Button type="button" variant="outline" />}>
              Cancelar
            </DialogTrigger>
            <BotonGuardar
              etiqueta="Cambiar rol"
              enviando={cambiandoRol}
              disabled={confirmacionDeshabilitada}
            />
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
