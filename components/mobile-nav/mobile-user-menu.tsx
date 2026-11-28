"use client"

import { useState } from "react"
import Link from "next/link"
import { ArrowLeftRight, CircleUserRound, LogOut } from "lucide-react"
import { toast } from "sonner"

import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { useAuth } from "@/components/auth-provider"
import { CambiarRolDialog } from "@/components/cuenta/cambiar-rol-dialog"
import { useRolesSesion } from "@/hooks/use-roles-sesion"

interface MobileUserMenuProps {
  isOpen: boolean
  onClose: () => void
}

export default function MobileUserMenu({ isOpen, onClose }: MobileUserMenuProps) {
  const { usuario, logout, rolActivo } = useAuth()
  const { hayOtroRolActivo } = useRolesSesion(rolActivo?.idRol ?? null)
  const [cerrandoSesion, setCerrandoSesion] = useState(false)
  const [dialogoCambiarRolAbierto, setDialogoCambiarRolAbierto] = useState(false)

  if (!usuario) return null

  const nombreCompleto = `${usuario.nombre} ${usuario.apellidoPat}`.trim()
  const rol = rolActivo?.nombreRol ?? "Usuario"

  const partes = nombreCompleto.split(" ")
  const fallback =
    partes.length >= 2
      ? partes[0][0].concat(partes[1][0])
      : partes[0].slice(0, 2)

  function handleLogout() {
    if (cerrandoSesion) return
    setCerrandoSesion(true)
    try {
      logout()
    } catch (error) {
      console.warn("Error al cerrar sesión:", error)
      toast.error("Error al cerrar sesión")
      setCerrandoSesion(false)
    }
  }

  return (
    <>
      {isOpen && (
        <>
          {/* Overlay */}
          <div
            className="fixed inset-0 z-30 bg-black/30 md:hidden"
            onClick={onClose}
          />

          {/* Panel flotante encima del bottom bar */}
          <div
            className="fixed left-1/2 z-40 -translate-x-1/2 animate-in fade-in slide-in-from-bottom-3 duration-200 md:hidden"
            style={{ bottom: "calc(7rem + env(safe-area-inset-bottom))" }}
          >
            <div className="w-[calc(100vw-2rem)] max-w-sm space-y-3 rounded-2xl border bg-background p-3 shadow-lg">
              {/* Info del usuario */}
              <div className="flex items-center gap-3 rounded-lg bg-muted/40 p-3">
                <Avatar>
                  <AvatarFallback className="rounded-lg">{fallback}</AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{nombreCompleto}</p>
                  <p className="truncate text-xs text-muted-foreground">{rol}</p>
                </div>
              </div>

              {/* Acceso a Cuenta */}
              <Link href="/cuenta" onClick={onClose} className="block">
                <Button variant="outline" className="w-full">
                  <CircleUserRound className="mr-2 h-4 w-4" />
                  Cuenta
                </Button>
              </Link>

              {hayOtroRolActivo && (
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => {
                    setDialogoCambiarRolAbierto(true)
                    onClose()
                  }}
                >
                  <ArrowLeftRight className="mr-2 h-4 w-4" />
                  Cambiar de rol
                </Button>
              )}

              {/* Botón logout */}
              <Button
                variant="destructive"
                onClick={handleLogout}
                disabled={cerrandoSesion}
                className="w-full"
              >
                <LogOut className="mr-2 h-4 w-4" />
                {cerrandoSesion ? "Cerrando sesión..." : "Cerrar sesión"}
              </Button>
            </div>
          </div>
        </>
      )}
      <CambiarRolDialog
        open={dialogoCambiarRolAbierto}
        onOpenChange={setDialogoCambiarRolAbierto}
      />
    </>
  )
}