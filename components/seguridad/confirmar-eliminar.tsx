"use client"

import { useState, type ReactNode } from "react"
import { Loader2, Trash2 } from "lucide-react"

import { Button, buttonVariants } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"
import type { VariantProps } from "class-variance-authority"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"

interface ConfirmarEliminarProps {
  titulo: string
  descripcion: string
  contenido?: ReactNode
  onConfirm: () => Promise<void>
  tooltip?: string
  className?: string
  disabled?: boolean
  forceOverlay?: boolean
  // Los siguientes existen para reutilizar la confirmacion en acciones que no
  // son borrados (por ejemplo activar un año como vigente). Sus defaults
  // reproducen exactamente el comportamiento de eliminar, asi que los call
  // sites que solo eliminan no cambian.
  textoBoton?: string
  icono?: ReactNode
  variantConfirmar?: VariantProps<typeof buttonVariants>["variant"]
  // Modo controlado: si se pasa `open`, el diálogo no se abre con su propio
  // trigger sino desde fuera, y el trigger se oculta. Es lo que permite
  // confirmar algo que se decidió en un submit y no en un clic.
  open?: boolean
  onOpenChange?: (open: boolean) => void
}

export function ConfirmarEliminar({
  titulo,
  descripcion,
  contenido,
  onConfirm,
  tooltip,
  className,
  disabled,
  forceOverlay = false,
  textoBoton = "Eliminar",
  icono = <Trash2 className="text-destructive" />,
  variantConfirmar = "destructive",
  open: openControlado,
  onOpenChange,
}: ConfirmarEliminarProps) {
  const [openInterno, setOpenInterno] = useState(false)
  const [cargando, setCargando] = useState(false)
  const controlado = openControlado !== undefined
  const open = controlado ? openControlado : openInterno

  function setOpen(valor: boolean) {
    if (!controlado) setOpenInterno(valor)
    onOpenChange?.(valor)
  }

  async function handleConfirm() {
    setCargando(true)
    try {
      await onConfirm()
      setOpen(false)
    } catch {
      // el error ya se muestra con toast desde la pantalla
    } finally {
      setCargando(false)
    }
  }

  const boton = (
    <Button
      variant="outline"
      size="icon-sm"
      className={tooltip && disabled
        ? cn(className, "aria-disabled:opacity-50 aria-disabled:active:translate-y-0 aria-disabled:hover:bg-background aria-disabled:hover:text-inherit dark:aria-disabled:hover:bg-input/30")
        : className}
      focusableWhenDisabled={!!tooltip}
      aria-label={`${textoBoton} ${titulo}`}
      disabled={disabled}
    />
  )
  const disparador = (
    <DialogTrigger render={tooltip ? <TooltipTrigger render={boton} /> : boton}>
      {icono}
    </DialogTrigger>
  )

  return (
    <Dialog open={open} onOpenChange={disabled ? undefined : setOpen}>
      {!controlado && (tooltip ? (
        <Tooltip>
          {disparador}
          <TooltipContent>{tooltip}</TooltipContent>
        </Tooltip>
      ) : disparador)}
      <DialogContent forceOverlay={forceOverlay}>
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
          <DialogDescription>{descripcion}</DialogDescription>
        </DialogHeader>
        {contenido}
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => setOpen(false)}
            disabled={disabled}
          >
            Cancelar
          </Button>
          <Button
            variant={variantConfirmar}
            onClick={handleConfirm}
            disabled={cargando}
          >
            {cargando && <Loader2 className="animate-spin" />}
            {textoBoton}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
