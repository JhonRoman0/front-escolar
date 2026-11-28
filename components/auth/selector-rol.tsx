"use client"

import { Lock } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import {
  ESTADOS_ROL_ASIGNADO,
  type EstadoRolAsignado,
  type RolAsignadoSesion,
} from "@/lib/api/auth"

const ETIQUETAS_ESTADO_ROL_ASIGNADO: Record<EstadoRolAsignado, string> = {
  [ESTADOS_ROL_ASIGNADO.ACTIVO]: "Disponible",
  [ESTADOS_ROL_ASIGNADO.INACTIVO]: "Inactivo",
  [ESTADOS_ROL_ASIGNADO.SUSPENDIDO]: "Suspendido",
}

interface SelectorRolProps {
  roles: RolAsignadoSesion[]
  idRolSeleccionado: number | null
  onSeleccionar: (idRol: number) => void
  idRolActual?: number | null
  deshabilitado?: boolean
}

export function SelectorRol({
  roles,
  idRolSeleccionado,
  onSeleccionar,
  idRolActual,
  deshabilitado = false,
}: SelectorRolProps) {
  return (
    <RadioGroup
      aria-label="Roles disponibles"
      className="grid-cols-1"
      disabled={deshabilitado}
      value={idRolSeleccionado === null ? "" : String(idRolSeleccionado)}
      onValueChange={(valor) => onSeleccionar(Number(valor))}
    >
      {roles.map((rol) => {
        const disponible = rol.estado === ESTADOS_ROL_ASIGNADO.ACTIVO
        const claseEstado =
          rol.estado === ESTADOS_ROL_ASIGNADO.SUSPENDIDO
            ? "text-destructive"
            : "text-muted-foreground"

        return (
          <RadioGroupItem
            key={rol.idRol}
            value={String(rol.idRol)}
            disabled={!disponible || deshabilitado}
            className="rounded-xl p-4 hover:bg-brand-subtle/60 disabled:hover:bg-transparent data-[checked]:border-brand-info data-[checked]:bg-brand-subtle/60"
          >
            <span className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-foreground group-data-[checked]/radio:text-brand-info">
                {rol.nombre}
              </span>
              {idRolActual === rol.idRol && (
                <Badge variant="secondary">Actual</Badge>
              )}
            </span>
            {!disponible && (
              <span className={`flex items-center gap-1 text-xs ${claseEstado}`}>
                <Lock className="size-3.5 shrink-0" aria-hidden="true" />
                {ETIQUETAS_ESTADO_ROL_ASIGNADO[rol.estado]}
              </span>
            )}
          </RadioGroupItem>
        )
      })}
    </RadioGroup>
  )
}
