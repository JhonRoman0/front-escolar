"use client"

import { useEffect, useMemo, useState } from "react"
import { toast } from "sonner"
import { CheckCheck, ChevronDown, Loader2, Save, TriangleAlert, Undo2, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Badge } from "@/components/ui/badge"
import {
  Accordion,
  AccordionItem,
  AccordionPanel,
  AccordionTrigger,
} from "@/components/ui/accordion"
import { Field, FieldContent, FieldLabel } from "@/components/ui/field"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

import { cn } from "@/lib/utils"
import { iconoModulo } from "@/lib/modulos"
import { esRolAdmin } from "@/lib/roles"
import { usePuede } from "@/hooks/use-permisos"
import { useAuth } from "@/components/auth-provider"
import { ConfirmarEliminar } from "./confirmar-eliminar"
import {
  useAcciones,
  useGuardarPermisosDelRol,
  useRoles,
  useRolesPermiso,
} from "@/hooks/use-seguridad"
import { useModulos } from "@/hooks/use-modulos"
import { CargandoTarjetas } from "./shared"

/** Permisos del rol: idPermiso → acciones concedidas. */
type Concesiones = Map<number, Set<string>>

const mismasAcciones = (a: Set<string>, b: Set<string>) =>
  a.size === b.size && [...a].every((x) => b.has(x))

/** Permisos que cambian entre lo guardado y el borrador. */
function diferencias(base: Concesiones, borrador: Concesiones): Set<number> {
  const ids = new Set<number>()
  base.forEach((acciones, id) => {
    const nuevas = borrador.get(id)
    if (!nuevas || !mismasAcciones(acciones, nuevas)) ids.add(id)
  })
  borrador.forEach((_, id) => {
    if (!base.has(id)) ids.add(id)
  })
  return ids
}

export default function AccesosTab() {
  const { data: roles = [] } = useRoles()
  const { data: modulos = [], isLoading: modulosCargando } = useModulos()
  const { data: todos, isLoading: rpCargando } = useRolesPermiso()
  const { data: acciones = [] } = useAcciones()
  const puedeEscribir = usePuede("ROLES_PERMISOS", "ACTUALIZAR")
  const { esAdmin, usuario, permisos } = useAuth()
  const guardar = useGuardarPermisosDelRol()
  // Apoderado: confirmar una vez antes de editar (afecta a todas sus cuentas).
  const [apoderadoDesbloqueado, setApoderadoDesbloqueado] = useState<number | null>(null)
  const [confirmarApoderado, setConfirmarApoderado] = useState(false)

  const [rolId, setRolId] = useState<string>("")
  const [abiertos, setAbiertos] = useState<string[]>([])
  // Cambios sin guardar: se editan aquí y se envían todos juntos con "Guardar cambios".
  const [borrador, setBorrador] = useState<Concesiones | null>(null)
  const [rolPendiente, setRolPendiente] = useState<string | null>(null)
  const [confirmarGuardar, setConfirmarGuardar] = useState(false)

  const rolesActivos = useMemo(
    () => roles.filter((r) => r.accesoId === 1 && !esRolAdmin(r.nombre)),
    [roles]
  )
  const rolEfectivo =
    rolId !== ""
      ? rolId
      : rolesActivos[0]
        ? String(rolesActivos[0].idRol)
        : ""
  const rolIdNum = rolEfectivo ? Number(rolEfectivo) : null

  // Nombres legibles de las acciones ("CREAR" → "Crear")
  const accionNombre = useMemo(() => {
    const mapa = new Map<string, string>()
    acciones.forEach((a) => mapa.set(a.codigo, a.nombre))
    return mapa
  }, [acciones])

  // Lo guardado en el servidor para el rol elegido.
  const guardado = useMemo(() => {
    const mapa: Concesiones = new Map()
    if (!rolIdNum || !todos) return mapa
    todos.forEach((rp) => {
      if (rp.rol.idRol === rolIdNum) mapa.set(rp.permiso.idPermiso, new Set(rp.acciones))
    })
    return mapa
  }, [todos, rolIdNum])

  const actual = borrador ?? guardado
  const cambiados = useMemo(() => diferencias(guardado, actual), [guardado, actual])
  const hayCambios = cambiados.size > 0

  // Al cerrar o recargar la pestaña con cambios sin guardar, el navegador pregunta.
  useEffect(() => {
    if (!hayCambios) return
    const avisar = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener("beforeunload", avisar)
    return () => window.removeEventListener("beforeunload", avisar)
  }, [hayCambios])

  const rolSeleccionado = roles.find((r) => r.idRol === rolIdNum)

  // Reglas del backend, reflejadas en pantalla (el ADMIN no las tiene):
  // no se tocan los propios roles y solo se da o quita lo que uno mismo tiene.
  const esPropio = !esAdmin && !!rolIdNum && !!usuario?.roles.some((r) => r.idRol === rolIdNum)
  const misAcciones = useMemo(() => {
    const mapa = new Map<string, Set<string>>()
    permisos?.modulos.forEach((m) =>
      m.permisos.forEach((p) => mapa.set(p.codigo, new Set(p.accionesConcedidas)))
    )
    return mapa
  }, [permisos])
  const tengoPermiso = (codigo: string) => esAdmin || misAcciones.has(codigo)
  const tengoAccion = (codigo: string, accion: string) =>
    esAdmin || !!misAcciones.get(codigo)?.has(accion)
  const esApoderado = rolSeleccionado?.nombre.trim().toLowerCase() === "apoderado"
  const apoderadoBloqueado = esApoderado && apoderadoDesbloqueado !== rolIdNum
  const bloqueado = !puedeEscribir || esPropio || apoderadoBloqueado || guardar.isPending

  type Permiso = { idPermiso: number; codigo: string; acciones: string[] }

  /** Quitar el permiso quita también sus acciones: todas deben ser tuyas. */
  const puedeQuitar = (permiso: Permiso, concedidas: Set<string>) =>
    tengoPermiso(permiso.codigo) && [...concedidas].every((a) => tengoAccion(permiso.codigo, a))

  function editar(cambio: (siguiente: Concesiones) => void) {
    setBorrador((previo) => {
      const siguiente: Concesiones = new Map(
        [...(previo ?? guardado)].map(([id, a]) => [id, new Set(a)])
      )
      cambio(siguiente)
      return siguiente
    })
  }

  function alternarPermiso(permiso: Permiso) {
    editar((m) => {
      if (m.has(permiso.idPermiso)) m.delete(permiso.idPermiso)
      else m.set(permiso.idPermiso, new Set())
    })
  }

  function alternarAccion(permiso: Permiso, accion: string) {
    editar((m) => {
      const concedidas = m.get(permiso.idPermiso)
      if (!concedidas) return
      if (concedidas.has(accion)) concedidas.delete(accion)
      else concedidas.add(accion)
    })
  }

  /** Marca (o desmarca) todas las acciones del permiso que tú puedes dar. */
  function todasLasAcciones(permiso: Permiso, marcar: boolean) {
    editar((m) => {
      const concedidas = m.get(permiso.idPermiso) ?? new Set<string>()
      permiso.acciones
        .filter((a) => tengoAccion(permiso.codigo, a))
        .forEach((a) => (marcar ? concedidas.add(a) : concedidas.delete(a)))
      m.set(permiso.idPermiso, concedidas)
    })
  }

  /** Da todo el módulo (permisos y acciones que tú tienes) o lo quita. */
  function todoElModulo(permisosModulo: Permiso[], marcar: boolean) {
    editar((m) => {
      permisosModulo.forEach((permiso) => {
        if (!tengoPermiso(permiso.codigo)) return
        const concedidas = m.get(permiso.idPermiso)
        if (marcar) {
          const nuevas = concedidas ?? new Set<string>()
          permiso.acciones.filter((a) => tengoAccion(permiso.codigo, a)).forEach((a) => nuevas.add(a))
          m.set(permiso.idPermiso, nuevas)
        } else if (concedidas) {
          if (puedeQuitar(permiso, concedidas)) m.delete(permiso.idPermiso)
          // Si no puedes quitarlo entero, se quitan solo las acciones que tienes.
          else [...concedidas].filter((a) => tengoAccion(permiso.codigo, a)).forEach((a) => concedidas.delete(a))
        }
      })
    })
  }

  function cambiarRol(valor: string) {
    if (valor === rolEfectivo) return
    if (hayCambios) {
      setRolPendiente(valor)
      return
    }
    setRolId(valor)
    setBorrador(null)
  }

  async function guardarCambios() {
    if (!rolIdNum) return
    try {
      const { cambios } = await guardar.mutateAsync({
        idRol: rolIdNum,
        permisos: [...actual].map(([idPermiso, a]) => ({ idPermiso, acciones: [...a] })),
      })
      setBorrador(null)
      toast.success(
        cambios === 0
          ? "No había cambios por guardar"
          : `Permisos guardados (${cambios} ${cambios === 1 ? "cambio" : "cambios"})`
      )
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudieron guardar los permisos")
    }
  }

  return (
    <Card>
      <CardContent className="flex flex-col gap-4 p-4">
        <div className="space-y-0.5">
          <h2 className="text-encabezado font-semibold tracking-tight">Accesos por rol</h2>
          <p className="text-pequeno leading-5 text-muted-foreground">
            Elige un rol y marca qué puede ver y hacer. Los cambios se aplican al pulsar Guardar cambios.
          </p>
        </div>

        {!puedeEscribir && (
          <div className="rounded-md border border-dashed bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
            Estás en modo de solo lectura: tu usuario no puede modificar los
            accesos. Contacta al administrador para cambios.
          </div>
        )}
        {puedeEscribir && !esAdmin && (
          <p className="text-pequeno text-muted-foreground">
            Solo puedes dar o quitar permisos y acciones que tú tienes.
          </p>
        )}

        <Field>
          <FieldLabel className="text-pequeno font-semibold">Rol</FieldLabel>
          <FieldContent>
            <Select value={rolEfectivo} onValueChange={(v) => cambiarRol(v ?? "")}>
              <SelectTrigger className="w-56">
                <SelectValue placeholder="Selecciona un rol">
                  {rolSeleccionado?.nombre}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {rolesActivos.map((rol) => (
                  <SelectItem key={rol.idRol} value={String(rol.idRol)}>
                    {rol.nombre}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FieldContent>
        </Field>

        {rolSeleccionado && (
          <p className="text-pequeno font-semibold text-gris-descripcion">
            Permisos del rol{" "}
            <span className="font-medium text-foreground">
              {rolSeleccionado.nombre}
            </span>
          </p>
        )}

        {puedeEscribir && esPropio && (
          <div className="rounded-md border border-dashed bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
            Es uno de tus roles: no puedes modificar sus permisos.
          </div>
        )}

        {puedeEscribir && !esPropio && apoderadoBloqueado && (
          <div className="flex flex-col gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 sm:flex-row dark:border-amber-800 dark:bg-amber-900/30 dark:text-amber-200 sm:items-center sm:justify-between">
            <span className="flex items-start gap-2">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" />
              Los cambios en este rol afectan a todas las cuentas de apoderados.
            </span>
            <Button variant="outline" size="sm" onClick={() => setConfirmarApoderado(true)}>
              Editar permisos
            </Button>
          </div>
        )}
        <ConfirmarEliminar
          open={confirmarApoderado}
          onOpenChange={setConfirmarApoderado}
          titulo="Editar permisos del Apoderado"
          descripcion="Lo que concedas o quites se aplicará al guardar a todas las cuentas de apoderados. ¿Continuar?"
          textoBoton="Continuar"
          icono={<TriangleAlert />}
          variantConfirmar="brand"
          onConfirm={async () => setApoderadoDesbloqueado(rolIdNum)}
        />
        <ConfirmarEliminar
          open={rolPendiente !== null}
          onOpenChange={(abierto) => !abierto && setRolPendiente(null)}
          titulo="Descartar cambios sin guardar"
          descripcion={`Tienes ${cambiados.size} ${cambiados.size === 1 ? "cambio" : "cambios"} sin guardar en el rol ${rolSeleccionado?.nombre ?? ""}. Si cambias de rol, se perderán.`}
          textoBoton="Descartar y cambiar"
          icono={<Undo2 className="text-destructive" />}
          onConfirm={async () => {
            setRolId(rolPendiente ?? "")
            setBorrador(null)
            setRolPendiente(null)
          }}
        />
        <ConfirmarEliminar
          open={confirmarGuardar}
          onOpenChange={setConfirmarGuardar}
          titulo="Guardar permisos"
          descripcion={`Se guardarán ${cambiados.size} ${cambiados.size === 1 ? "cambio" : "cambios"} en el rol ${rolSeleccionado?.nombre ?? ""}. Los usuarios con este rol tendrán que volver a iniciar sesión para aplicar sus nuevos accesos.`}
          textoBoton="Guardar cambios"
          icono={<Save />}
          variantConfirmar="brand"
          onConfirm={guardarCambios}
        />

        {!rolIdNum ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No hay roles activos para configurar.
          </p>
        ) : modulosCargando || rpCargando ? (
          <CargandoTarjetas filas={4} />
        ) : (
          <Accordion multiple value={abiertos} onValueChange={setAbiertos}>
            {modulos
              .filter((m) => m.accesoId !== 2)
              .map((modulo) => {
                const Icono = iconoModulo(modulo.icono)
                const permisosModulo = modulo.permisos.filter(
                  (p) => p.accesoId !== 2
                )
                const concedidos = permisosModulo.filter((p) =>
                  actual.has(p.idPermiso)
                ).length
                const modificados = permisosModulo.filter((p) => cambiados.has(p.idPermiso)).length
                const propios = permisosModulo.filter((p) => tengoPermiso(p.codigo))
                // El módulo está completo si tiene todo lo que tú podrías darle.
                const completo = propios.every((p) => {
                  const a = actual.get(p.idPermiso)
                  return !!a && p.acciones.every((x) => !tengoAccion(p.codigo, x) || a.has(x))
                })
                return (
                  <AccordionItem
                    key={modulo.idModulo}
                    value={String(modulo.idModulo)}
                    className="overflow-hidden rounded-3xl border bg-card"
                  >
                    <AccordionTrigger className="gap-2 rounded-none px-3 py-3 aria-expanded:bg-brand-subtle">
                      <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 group-aria-expanded/accordion-trigger:rotate-180" />
                      <Icono className="size-4 text-primary" />
                      <span className="text-[16px] font-semibold">
                        {modulo.modulo}
                      </span>
                      <span className="ml-auto flex items-center gap-1.5">
                        {modificados > 0 && (
                          <span className="hidden rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-800 sm:inline dark:bg-amber-900/40 dark:text-amber-200">
                            {modificados} sin guardar
                          </span>
                        )}
                        <Badge
                          variant="rol"
                          className="border border-[#F99119] text-[10px]"
                        >
                          {concedidos}/{permisosModulo.length} permitidos
                        </Badge>
                      </span>
                    </AccordionTrigger>
                    <AccordionPanel className="border-t px-3 pb-3">
                      <div className="animate-in fade-in slide-in-from-top-1 space-y-2 pt-3 duration-200">
                        {!bloqueado && propios.length > 0 && (
                          <div className="flex flex-wrap items-center justify-end gap-2">
                            <Button
                              variant="outline"
                              size="xs"
                              disabled={completo}
                              onClick={() => todoElModulo(permisosModulo, true)}
                            >
                              <CheckCheck />
                              Marcar todo el módulo
                            </Button>
                            <Button
                              variant="ghost"
                              size="xs"
                              disabled={concedidos === 0}
                              onClick={() => todoElModulo(permisosModulo, false)}
                            >
                              <X />
                              Quitar todo
                            </Button>
                          </div>
                        )}
                        {permisosModulo.map((permiso) => {
                          const concedidas = actual.get(permiso.idPermiso)
                          const asignado = !!concedidas
                          const modificado = cambiados.has(permiso.idPermiso)
                          const puedeMarcarPermiso = concedidas
                            ? puedeQuitar(permiso, concedidas)
                            : tengoPermiso(permiso.codigo)
                          const mias = permiso.acciones.filter((a) => tengoAccion(permiso.codigo, a))
                          const todasMarcadas = !!concedidas && mias.every((a) => concedidas.has(a))
                          return (
                            <div
                              key={permiso.idPermiso}
                              className={cn(
                                "rounded-2xl border px-3 py-2 transition-colors",
                                modificado && "border-amber-300 bg-amber-50/60 dark:border-amber-800 dark:bg-amber-900/15"
                              )}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <label className="flex items-center gap-2">
                                  <Checkbox
                                    checked={asignado}
                                    disabled={bloqueado || !puedeMarcarPermiso}
                                    onCheckedChange={() => alternarPermiso(permiso)}
                                  />
                                  <span className="text-pequeno font-semibold">
                                    {permiso.nombre}
                                  </span>
                                  {modificado && (
                                    <span
                                      className="size-1.5 rounded-full bg-amber-500"
                                      aria-label="Cambio sin guardar"
                                    />
                                  )}
                                </label>
                                {asignado && permiso.acciones.length > 0 && (
                                  <div className="flex items-center gap-2">
                                    <span className="text-[11px] tabular-nums text-muted-foreground">
                                      {concedidas.size}/{permiso.acciones.length} acciones
                                    </span>
                                    {!bloqueado && mias.length > 0 && (
                                      <Button
                                        variant="link"
                                        size="xs"
                                        className="h-auto px-0 text-[11px]"
                                        onClick={() => todasLasAcciones(permiso, !todasMarcadas)}
                                      >
                                        {todasMarcadas ? "Quitar todas" : "Marcar todas"}
                                      </Button>
                                    )}
                                  </div>
                                )}
                              </div>
                              {asignado && permiso.acciones.length > 0 && (
                                <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-2 pl-7">
                                  {permiso.acciones.map((accion) => (
                                    <label
                                      key={accion}
                                      className="flex items-center gap-1.5 text-[11px] font-light"
                                    >
                                      <Checkbox
                                        checked={concedidas.has(accion)}
                                        disabled={bloqueado || !tengoAccion(permiso.codigo, accion)}
                                        onCheckedChange={() => alternarAccion(permiso, accion)}
                                      />
                                      <span>
                                        {permiso.etiquetas?.[accion] ??
                                          accionNombre.get(accion) ??
                                          accion}
                                      </span>
                                    </label>
                                  ))}
                                  {concedidas.size === 0 && (
                                    <span className="text-[11px] font-light text-muted-foreground">
                                      Solo lectura
                                    </span>
                                  )}
                                </div>
                              )}
                              {/* Módulos de consulta, sin nada que crear ni editar. */}
                              {asignado && permiso.acciones.length === 0 && (
                                <p className="mt-2 pl-7 text-[11px] font-light text-muted-foreground">
                                  Solo lectura
                                </p>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    </AccordionPanel>
                  </AccordionItem>
                )
              })}
          </Accordion>
        )}

        {/* Barra flotante: aparece con cambios sin guardar y acompaña el scroll. En el
            celular se eleva sobre la barra de navegación inferior. */}
        {hayCambios && (
          <div className="sticky bottom-[calc(6.5rem+env(safe-area-inset-bottom))] z-20 md:bottom-4">
            <div
              role="status"
              className="animate-in fade-in slide-in-from-bottom-3 mx-auto flex max-w-2xl flex-col gap-3 rounded-2xl border border-primary/20 bg-background/95 px-4 py-3 shadow-lg ring-1 ring-black/5 backdrop-blur duration-300 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-center gap-3">
                <span className="relative flex size-2.5 shrink-0">
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-amber-400 opacity-60" />
                  <span className="relative inline-flex size-2.5 rounded-full bg-amber-500" />
                </span>
                <div className="leading-tight">
                  <p className="text-sm font-semibold">
                    {cambiados.size} {cambiados.size === 1 ? "cambio sin guardar" : "cambios sin guardar"}
                  </p>
                  <p className="text-[12px] text-muted-foreground">
                    Rol {rolSeleccionado?.nombre}: se aplican al guardar.
                  </p>
                </div>
              </div>
              <div className="flex gap-2 sm:shrink-0">
                <Button
                  variant="ghost"
                  className="flex-1 sm:flex-none"
                  disabled={guardar.isPending}
                  onClick={() => setBorrador(null)}
                >
                  <Undo2 />
                  Descartar
                </Button>
                <Button
                  variant="brand"
                  className="flex-1 sm:flex-none"
                  disabled={guardar.isPending}
                  onClick={() => setConfirmarGuardar(true)}
                >
                  {guardar.isPending ? <Loader2 className="animate-spin" /> : <Save />}
                  Guardar cambios
                </Button>
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
