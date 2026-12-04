"use client"

import { useCallback, useMemo, useState } from "react"
import { toast } from "sonner"
import { CalendarDays, CircleHelp, ListOrdered, SlidersHorizontal, Clock3, Lock, CloudSun, DoorOpen, GraduationCap, Pencil, Sun, TriangleAlert, X, type LucideIcon } from "lucide-react"
import { zodResolver } from "@hookform/resolvers/zod"
import { Controller, useForm, useWatch } from "react-hook-form"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

import { EstadoBadge } from "@/components/seguridad/estado-badge"
import { ConfirmarEliminar } from "@/components/seguridad/confirmar-eliminar"
import { BotonNuevo } from "@/components/shared/boton-nuevo"
import { BotonReintentar } from "@/components/shared/boton-reintentar"
import { BotonGuardar } from "@/components/shared/boton-guardar"
import { FilterSelect } from "@/components/shared/filter-select"
import { HeaderSeccion } from "@/components/shared/header-seccion"
import { TablaPaginacion } from "@/components/shared/paginacion-tabla"
import { SelectorFecha } from "@/components/shared/selector-fecha"
import { useEliminarConToast } from "@/hooks/use-eliminar-toast"
import { guardarConToast } from "@/hooks/guardar-con-toast"
import { useResetAlAbrir } from "@/hooks/use-reset-al-abrir"
import {
  AccionesFila,
  CampoAcceso,
  CargandoTarjetas,
  FilasCargando,
  MensajeSinDatos,
} from "@/components/shared/table-helpers"
import {
  useAniosEscolares,
  useAula,
  useAulas,
  useCambiarEstadoAnioEscolar,
  useCrudAniosEscolares,
  useCrudAulas,
  useCrudTurnos,
  useTurnos,
} from "@/hooks/use-academico"
import type {
  AnioEscolarResponse,
  AulaResponse,
  TurnoResponse,
} from "@/lib/api/academico"
import { ACCESO, anioParaFiltro, ESTADO_ANIO, estadoAnioTexto, horaCorta, TIPOS_AULA, type SeccionDelAula, type TipoAula } from "@/lib/api/academico"
import type { Paginated } from "@/lib/api"
import { cn } from "@/lib/utils"
import { type TurnoFranja } from "@/lib/turnos"
import { ConfiguracionAcademicaTab } from "./configuracion-academica-tab"
import { fechaHoyISO, rangoLectivo } from "@/lib/fechas"
import {
  anioEscolarSchema,
  CAPACIDAD_MAX,
  CAPACIDAD_MIN,
  crearAulaSchema,
  crearTurnoSchema,
  LIMITE_NOMBRE_AULA,
  sanitizarNombreAula,
  type AnioEscolarValues,
  type AulaValues,
  type TurnoValues,
} from "@/lib/schemas/academico"
import { usePuede } from "@/hooks/use-permisos"
import { SeccionesEstructura } from "./secciones-estructura"
import { tonoDe } from "./secciones-por-nivel"
import { OrdenGradosTab } from "./orden-grados-tab"

interface CatalogosTabProps {
  puedeTurnos: boolean
  puedeAnios: boolean
  puedeAulas: boolean
  puedeGrados: boolean
  puedeConfiguracion: boolean
  puedeOrdenGrados: boolean
}

type EstructuraKey = "anios" | "grados" | "orden" | "turnos" | "aulas" | "configuracion"

export default function CatalogosTab({
  puedeTurnos,
  puedeAnios,
  puedeAulas,
  puedeGrados,
  puedeConfiguracion,
  puedeOrdenGrados,
}: CatalogosTabProps) {
  // Orden de configuración: primero los catálogos libres (turnos, aulas), luego el
  // año escolar y al final grados, que es el único que depende de los anteriores.
  const opciones: { value: EstructuraKey; label: string; icon: React.ElementType; show: boolean }[] = useMemo(
    () => [
      { value: "turnos", label: "Turnos", icon: Clock3, show: puedeTurnos },
      { value: "aulas", label: "Aulas", icon: DoorOpen, show: puedeAulas },
      { value: "anios", label: "Año escolar", icon: CalendarDays, show: puedeAnios },
      { value: "grados", label: "Secciones", icon: GraduationCap, show: puedeGrados },
      { value: "orden", label: "Orden de grados", icon: ListOrdered, show: puedeOrdenGrados },
      { value: "configuracion", label: "Configuración académica", icon: SlidersHorizontal, show: puedeConfiguracion },
    ],
    [puedeAnios, puedeAulas, puedeGrados, puedeTurnos, puedeConfiguracion, puedeOrdenGrados]
  )

  const visibles = opciones.filter((o) => o.show)
  const defaultValue = visibles[0]?.value ?? "turnos"
  // null = todavía en la primera pestaña visible; un valor = navigated a mano,
  // necesario para que el panel de requisitos de grados pueda llevar al usuario.
  const [activo, setActivo] = useState<EstructuraKey | null>(null)

  if (!visibles.length) return null

  return (
    <Tabs
      value={activo ?? defaultValue}
      onValueChange={(v) => setActivo(v as EstructuraKey)}
      className="flex flex-col gap-4"
    >
      <div className="overflow-x-auto">
        <TabsList variant="line" className="w-full justify-start gap-6 rounded-none bg-transparent p-0 sm:gap-8">
          {visibles.map((o) => {
            const Icon = o.icon
            return (
              <TabsTrigger key={o.value} value={o.value} className="flex-none gap-2 py-3">
                <Icon className="size-4" />
                {o.label}
              </TabsTrigger>
            )
          })}
        </TabsList>
      </div>

      {puedeTurnos && (
        <TabsContent value="turnos">
          <TurnosTab />
        </TabsContent>
      )}
      {puedeAulas && (
        <TabsContent value="aulas">
          <AulasTab />
        </TabsContent>
      )}
      {puedeAnios && (
        <TabsContent value="anios">
          <AniosTab />
        </TabsContent>
      )}
      {puedeGrados && (
        <TabsContent value="grados">
          <SeccionesEstructura
            onIrATurnos={puedeTurnos ? () => setActivo("turnos") : undefined}
            onIrAAnios={puedeAnios ? () => setActivo("anios") : undefined}
          />
        </TabsContent>
      )}
      {puedeOrdenGrados && (
        <TabsContent value="orden">
          <OrdenGradosTab />
        </TabsContent>
      )}
      {puedeConfiguracion && (
        <TabsContent value="configuracion">
          <ConfiguracionAcademicaTab />
        </TabsContent>
      )}
    </Tabs>
  )
}

// ── Aulas: tipo y uso ────────────────────────────────────────────────────

const VARIANTE_TIPO_AULA: Record<TipoAula, "secondary" | "info" | "success"> = {
  SALON: "secondary",
  AMBIENTE: "info",
  COMPARTIDO: "success",
}

function BadgeTipoAula({ tipo }: { tipo: TipoAula }) {
  return <Badge variant={VARIANTE_TIPO_AULA[tipo]}>{TIPOS_AULA.find((t) => t.value === tipo)?.label ?? tipo}</Badge>
}

/** "3 años B – Mañana 2026" → sección resaltada y turno y año en gris. */
/** Etiqueta con el color del nivel, como en Secciones y Orden de grados. */
function SeccionesDelSalon({ secciones, conAnio = false, className }: { secciones: SeccionDelAula[]; conAnio?: boolean; className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-center gap-x-3 gap-y-1.5", className)}>
      {secciones.map((s) => (
        <span key={`${s.idAnio}-${s.nivel}-${s.grado}-${s.seccion}-${s.turno}`} className="inline-flex items-center gap-1.5">
          <Badge
            variant="outline"
            className={cn("h-6 rounded-full px-2.5 text-[12px] font-semibold ring-1 ring-inset", tonoDe(s.nivel).badge)}
          >
            {s.nivel} {s.grado} {s.seccion}
          </Badge>
          <span className="text-xs text-muted-foreground">
            {s.turno}{conAnio ? ` ${s.anio}` : ""}
          </span>
        </span>
      ))}
    </div>
  )
}

/** Quién usa el aula en el año elegido: las secciones de un salón, o para qué sirve un ambiente. */
function UsoAula({ aula, anio }: { aula: AulaResponse; anio?: AnioEscolarResponse }) {
  if (aula.tipo === "SALON") {
    const delAnio = aula.secciones.filter((s) => s.idAnio === anio?.idAnio)
    return delAnio.length ? (
      <SeccionesDelSalon secciones={delAnio} className="justify-center" />
    ) : (
      <span className="text-xs text-muted-foreground">{anio ? `Libre en ${anio.anio}` : "Libre"}</span>
    )
  }
  return (
    <span className="text-xs text-muted-foreground">
      {aula.tipo === "AMBIENTE" ? "Todas las secciones, una clase a la vez" : "Todas las secciones, varias clases a la vez"}
    </span>
  )
}

// ── Cursos (export para top-level) ──────────────────────────────────────

export { CursosTab } from "./cursos-tab"

// ── Aulas ────────────────────────────────────────────────────────────────

const TAMANIO_PAGINA = 10

function AulasTab() {
  const { data, isLoading, isError, refetch } = useAulas()
  const crud = useCrudAulas()
  const puedeCrear = usePuede("AULAS", "CREAR")
  const puedeActualizar = usePuede("AULAS", "ACTUALIZAR")
  const puedeEliminar = usePuede("AULAS", "ELIMINAR")
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editando, setEditando] = useState<AulaResponse | null>(null)
  const [page, setPage] = useState(0)
  const { data: anios = [] } = useAniosEscolares()
  const [idAnioElegido, setIdAnioElegido] = useState<number | null>(null)
  const anioFiltro = anios.find((a) => a.idAnio === idAnioElegido) ?? anioParaFiltro(anios)

  // "" = "Todos los estados". El filtro es local sobre los datos ya cargados.
  const [estadoFiltro, setEstadoFiltro] = useState("")
  const [tipoFiltro, setTipoFiltro] = useState("")
  const aulasFiltradas = (data ?? [])
    .filter((aula) => estadoFiltro === "" || String(aula.accesoId) === estadoFiltro)
    .filter((aula) => tipoFiltro === "" || aula.tipo === tipoFiltro)
    .sort((a, b) => b.idAula - a.idAula)

  const totalRegistros = aulasFiltradas.length
  const totalPaginas = Math.ceil(totalRegistros / TAMANIO_PAGINA)
  const pagina = Math.min(page, Math.max(0, totalPaginas - 1))
  const fin = Math.min((pagina + 1) * TAMANIO_PAGINA, totalRegistros)
  const aulasPaginadas = aulasFiltradas.slice(pagina * TAMANIO_PAGINA, fin)
  const datosPaginacion: Paginated<AulaResponse> = {
    content: aulasPaginadas,
    totalElements: totalRegistros,
    totalPages: totalPaginas,
    size: TAMANIO_PAGINA,
    number: pagina,
    numberOfElements: aulasPaginadas.length,
    first: pagina === 0,
    last: pagina >= totalPaginas - 1,
    empty: totalRegistros === 0,
  }

  // Los nombres ya registrados, sin incluir el que se está editando: el schema
  // dinámico del diálogo compara contra esta lista, así que un aula nunca choca
  // consigo misma al guardar, pero sí contra cualquier otra.
  const nombresEnUso = useMemo(
    () =>
      (data ?? [])
        .filter((aula) => aula.idAula !== editando?.idAula)
        .map((aula) => aula.nombre),
    [data, editando],
  )

  const eliminarConToast = useEliminarConToast()

  async function handleEliminar(aula: AulaResponse) {
    const ultimaFilaDeLaPagina = aulasPaginadas.length === 1 && pagina > 0
    let eliminada = false
    await eliminarConToast(
      (id) =>
        crud.eliminar.mutateAsync(id).then(() => {
          eliminada = true
        }),
      {
        id: aula.idAula,
        mensaje: `Aula "${aula.nombre}" eliminada`,
      }
    )
    if (eliminada && ultimaFilaDeLaPagina) {
      setPage((p) => p - 1)
    }
  }

  return (
    <Card>
      <CardContent className="flex flex-col gap-4 p-4">
        <HeaderSeccion
          titulo="Aulas"
          descripcion="Los salones o ambientes disponibles para las clases."
          acciones={
            <BotonNuevo
              texto="Nueva aula"
              puedeCrear={puedeCrear}
              onClick={() => {
                setEditando(null)
                setDialogOpen(true)
              }}
            />
          }
        />
        <div className="flex flex-wrap items-center gap-3">
          <FilterSelect
            value={anioFiltro ? String(anioFiltro.idAnio) : ""}
            onValueChange={(valor) => {
              setIdAnioElegido(Number(valor))
              setPage(0)
            }}
            options={[...anios]
              .sort((a, b) => b.anio.localeCompare(a.anio))
              .map((a) => ({ value: String(a.idAnio), label: `${a.anio} · ${estadoAnioTexto(a.estado)}` }))}
            includeAll={false}
            className="w-[180px] max-w-full shrink-0"
          />
          <FilterSelect
            value={tipoFiltro}
            onValueChange={(valor) => {
              setTipoFiltro(valor)
              setPage(0)
            }}
            options={TIPOS_AULA.map((t) => ({ value: t.value, label: t.label }))}
            allLabel="Todos los tipos"
            className="w-[180px] max-w-full shrink-0"
          />
          <FilterSelect
            value={estadoFiltro}
            onValueChange={(valor) => {
              setEstadoFiltro(valor)
              setPage(0)
            }}
            options={[
              { value: String(ACCESO.ACTIVO), label: "Activo" },
              { value: String(ACCESO.INACTIVO), label: "Inactivo" },
            ]}
            allLabel="Todos los estados"
            className="w-[180px] max-w-full shrink-0"
          />
        </div>
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader appearance="soft-gray">
              <TableRow>
                <TableHead>Aula</TableHead>
                <TableHead className="text-center">Tipo</TableHead>
                <TableHead className="text-center">Capacidad</TableHead>
                <TableHead className="text-center">Uso</TableHead>
                <TableHead className="text-center">Estado</TableHead>
                <TableHead className="text-center">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <FilasCargando columnas={6} />
              ) : isError ? (
                <MensajeSinDatos columnas={6} mensaje="No se pudo cargar. Recarga la pantalla." />
              ) : !data?.length ? (
                <MensajeSinDatos columnas={6} mensaje="Aún no hay aulas." />
              ) : !aulasFiltradas.length ? (
                <MensajeSinDatos
                  columnas={6}
                  mensaje="No hay aulas que coincidan con los filtros seleccionados."
                />
              ) : (
                aulasPaginadas.map((aula) => (
                  <TableRow key={aula.idAula}>
                    <TableCell className="font-medium">{aula.nombre}</TableCell>
                    <TableCell className="text-center">
                      <BadgeTipoAula tipo={aula.tipo} />
                    </TableCell>
                    <TableCell className="text-center">{aula.capacidad ?? "—"}</TableCell>
                    <TableCell className="text-center">
                      <UsoAula aula={aula} anio={anioFiltro} />
                    </TableCell>
                    <TableCell className="text-center">
                      <EstadoBadge accesoId={aula.accesoId} />
                    </TableCell>
                    <TableCell className="text-center">
                      <AccionesFila tooltipEditar="Editar aula" tooltipEliminar="Eliminar aula"
                        className="justify-center"
                        puedeActualizar={puedeActualizar}
                        puedeEliminar={puedeEliminar}
                        onEditar={() => {
                          setEditando(aula)
                          setDialogOpen(true)
                        }}
                        onEliminar={() => handleEliminar(aula)}
                        tituloEliminar="Eliminar aula"
                        descripcionEliminar={`¿Seguro que quieres eliminar el aula "${aula.nombre}"?`}
                        ariaEditar={`Editar ${aula.nombre}`}
                      />
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
        {isError && <BotonReintentar refetch={refetch} />}
        <TablaPaginacion data={data ? datosPaginacion : null} onPage={setPage} />
        <AulaDialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          aula={editando}
          nombresEnUso={nombresEnUso}
          crear={crud.crear}
          actualizar={crud.actualizar}
        />
      </CardContent>
    </Card>
  )
}

// ── Turnos ───────────────────────────────────────────────────────────────

const CAMPOS_TURNO: {
  name: "horaEntrada" | "horaEntradaLimite" | "horaFaltaLimite" | "horaSalida"
  label: string
  descripcion: string
}[] = [
  { name: "horaEntrada", label: "Hora de entrada", descripcion: "La hora en que los estudiantes llegan al colegio." },
  { name: "horaEntradaLimite", label: "Límite de puntualidad", descripcion: "Hasta esta hora la asistencia se marca como puntual." },
  { name: "horaFaltaLimite", label: "Tardanza hasta", descripcion: "Desde el límite de puntualidad hasta esta hora se marca como tardanza." },
  { name: "horaSalida", label: "Hora de salida", descripcion: "Desde el límite de tardanza hasta esta hora se puede marcar como justificada, si el alumno justifica a tiempo." },
]

function TurnosTab() {
  const { data, isLoading, isError, refetch } = useTurnos()
  const crud = useCrudTurnos()
  const puedeCrear = usePuede("TURNOS", "CREAR")
  const puedeActualizar = usePuede("TURNOS", "ACTUALIZAR")
  const puedeEliminar = usePuede("TURNOS", "ELIMINAR")
  const [editandoId, setEditandoId] = useState<number | null>(null)
  const [nuevoOpen, setNuevoOpen] = useState(false)
  const eliminarConToast = useEliminarConToast()

  // Turnos activos guardados: el formulario los usa para que no se crucen.
  const franjas = useMemo<TurnoFranja[]>(
    () =>
      (data ?? [])
        .filter((t) => (t.accesoId ?? ACCESO.ACTIVO) === ACCESO.ACTIVO)
        .map((t) => ({
          id: t.idTurno,
          nombre: t.nombre,
          horaEntrada: horaCorta(t.horaEntrada),
          horaSalida: horaCorta(t.horaSalida),
        })),
    [data],
  )

  return (
    <Card>
      <CardContent className="flex flex-col gap-4 p-4">
        <HeaderSeccion
          titulo="Turnos"
          descripcion="Horarios de entrada y tardanza por turno"
          acciones={<BotonNuevo texto="Nuevo turno" puedeCrear={puedeCrear} onClick={() => setNuevoOpen(true)} />}
        />
        {isLoading ? (
          <CargandoTarjetas filas={2} />
        ) : isError ? (
          <div className="rounded-lg border p-8 text-center text-sm text-muted-foreground">No se pudieron cargar los turnos. Recarga la pantalla.</div>
        ) : !data?.length ? (
          <div className="rounded-lg border p-8 text-center text-sm text-muted-foreground">Aún no hay turnos configurados.</div>
        ) : (
          <div className="flex flex-col gap-3">
            {data.map((turno) => (
              <TurnoCard
                key={turno.idTurno}
                turno={turno}
                franjas={franjas}
                puedeEditar={puedeActualizar}
                puedeEliminar={puedeEliminar}
                editando={editandoId === turno.idTurno}
                onEditar={() => setEditandoId(turno.idTurno)}
                onCancelar={() => setEditandoId(null)}
                actualizar={crud.actualizar}
                onEliminar={() =>
                  eliminarConToast(crud.eliminar.mutateAsync, {
                    id: turno.idTurno,
                    mensaje: `Turno "${turno.nombre}" eliminado`,
                  })
                }
              />
            ))}
          </div>
        )}
        {isError && (
          <div><BotonReintentar refetch={refetch} /></div>
        )}
        {nuevoOpen && (
          <NuevoTurnoDialog onOpenChange={setNuevoOpen} franjas={franjas} crear={crud.crear} />
        )}
      </CardContent>
    </Card>
  )
}

function claveIconoTurno(nombre: string) {
  const n = nombre.toLowerCase()
  if (n.includes("mañana") || n.includes("manana") || n.includes("am")) return "manana"
  if (n.includes("tarde") || n.includes("noche") || n.includes("pm")) return "tarde"
  return "otro"
}

const ICONOS_TURNO: Record<string, LucideIcon> = { manana: Sun, tarde: CloudSun, otro: Clock3 }

function TurnoCard({
  turno,
  franjas,
  puedeEditar,
  puedeEliminar,
  editando,
  onEditar,
  onCancelar,
  actualizar,
  onEliminar,
}: {
  turno: TurnoResponse
  franjas: TurnoFranja[]
  puedeEditar: boolean
  puedeEliminar: boolean
  editando: boolean
  onEditar: () => void
  onCancelar: () => void
  actualizar: ReturnType<typeof useCrudTurnos>["actualizar"]
  onEliminar: () => Promise<void>
}) {
  // El turno se valida contra el que lo precede en la jornada. Editar el
  // primero de la cadena nunca falla por los que vienen después.
  const schema = useMemo(
    () => crearTurnoSchema(franjas, turno.idTurno),
    [franjas, turno.idTurno],
  )
  const valores = {
    nombre: turno.nombre,
    horaEntrada: horaCorta(turno.horaEntrada),
    horaEntradaLimite: horaCorta(turno.horaEntradaLimite),
    horaFaltaLimite: horaCorta(turno.horaFaltaLimite),
    horaSalida: horaCorta(turno.horaSalida),
    accesoId: turno.accesoId ?? ACCESO.ACTIVO,
  }
  const form = useForm<TurnoValues>({
    resolver: zodResolver(schema),
    // Con onChange el aviso aparece apenas el horario queda inválido, sin
    // esperar a pulsar Guardar. Las horas vienen de la base, así que no hay
    // campos vacíos que generen ruido.
    mode: "onChange",
    defaultValues: valores,
  })
  const enviando = actualizar.isPending
  const Icono = ICONOS_TURNO[claveIconoTurno(turno.nombre)]

  function editar() {
    form.reset(valores)
    // Las cuatro horas vienen de la base y son obligatorias, así que validar
    // acá no inventa errores de formato: solo saca a la luz un conflicto que
    // ya estaba guardado.
    void form.trigger()
    onEditar()
  }

  function cancelar() {
    form.reset(valores)
    onCancelar()
  }

  async function guardar(values: TurnoValues) {
    try {
      await actualizar.mutateAsync({ id: turno.idTurno, data: values })
      toast.success(`Turno "${turno.nombre}" actualizado`)
      onCancelar()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Error al guardar")
    }
  }

  return (
    <div className="rounded-lg border">
      <div className="flex items-center justify-between gap-3 border-b px-4 py-3">
        <div className="flex items-center gap-2">
          <Icono className="size-4 text-muted-foreground" />
          <span className="text-sm font-medium">{turno.nombre}</span>
        </div>
        {!editando && (puedeEditar || puedeEliminar) && (
          <div className="flex items-center gap-2">
            {puedeEditar && (
              <Button variant="outline" size="sm" onClick={editar}>
                <Pencil /> Editar
              </Button>
            )}
            {puedeEliminar && (
              <ConfirmarEliminar
                titulo={`Eliminar el turno ${turno.nombre}`}
                descripcion={`Se eliminará el turno "${turno.nombre}". No se puede si tiene secciones o recreos.`}
                onConfirm={onEliminar}
              />
            )}
          </div>
        )}
      </div>
      {editando ? (
        <form onSubmit={form.handleSubmit(guardar)} className="flex flex-col gap-4 p-4" noValidate>
          <TooltipProvider delay={0}>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {CAMPOS_TURNO.map((campo) => (
                <Controller
                  key={campo.name}
                  control={form.control}
                  name={campo.name}
                  render={({ field }) => (
                    <Field>
                      <div className="flex items-center gap-1.5">
                        <FieldLabel>{campo.label}</FieldLabel>
                        <Tooltip>
                          <TooltipTrigger aria-label={`Info ${campo.label}`} className="inline-flex size-5 items-center justify-center rounded-full p-0.5 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring">
                            <CircleHelp className="size-3 text-brand" />
                          </TooltipTrigger>
                          <TooltipContent side="top" sideOffset={6} className="max-w-[220px] text-xs leading-snug">
                            <p>{campo.descripcion}</p>
                          </TooltipContent>
                        </Tooltip>
                      </div>
                      <FieldContent>
                        <Input type="time" {...field} />
                        <FieldError errors={[form.formState.errors[campo.name]]} />
                      </FieldContent>
                    </Field>
                  )}
                />
              ))}
            </div>
          </TooltipProvider>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={cancelar}>
              <X /> Cancelar
            </Button>
            <BotonGuardar etiqueta="Guardar" enviando={enviando} size="sm" />
          </div>
        </form>
      ) : (
        <div className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2 lg:grid-cols-4">
          {CAMPOS_TURNO.map((campo) => (
            <div key={campo.name} className="space-y-0.5">
              <p className="text-xs text-muted-foreground">{campo.label}</p>
              <p className="font-mono text-sm">{horaCorta(turno[campo.name])}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// Id con el que un turno nuevo entra a la cadena: va después de los que
// empiezan a la misma hora, igual que en el backend (TurnoService.create).
const ID_TURNO_NUEVO = Number.MAX_SAFE_INTEGER

function NuevoTurnoDialog({
  onOpenChange,
  franjas,
  crear,
}: {
  onOpenChange: (open: boolean) => void
  franjas: TurnoFranja[]
  crear: ReturnType<typeof useCrudTurnos>["crear"]
}) {
  const schema = useMemo(() => crearTurnoSchema(franjas, ID_TURNO_NUEVO), [franjas])
  const form = useForm<TurnoValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      nombre: "",
      horaEntrada: "",
      horaEntradaLimite: "",
      horaFaltaLimite: "",
      horaSalida: "",
      accesoId: ACCESO.ACTIVO,
    },
  })

  async function guardar(values: TurnoValues) {
    await guardarConToast(async () => {
      await crear.mutateAsync({ ...values, nombre: values.nombre.trim() })
      toast.success(`Turno "${values.nombre.trim()}" creado`)
      onOpenChange(false)
    })
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold tracking-tight">Nuevo turno</DialogTitle>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(guardar)} className="space-y-5" noValidate>
          <FieldGroup>
            <Controller
              control={form.control}
              name="nombre"
              render={({ field }) => (
                <Field>
                  <FieldLabel>Nombre del turno</FieldLabel>
                  <FieldContent>
                    <Input placeholder="Ej: Noche" autoFocus maxLength={50} {...field} />
                    <FieldError errors={[form.formState.errors.nombre]} />
                  </FieldContent>
                </Field>
              )}
            />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {CAMPOS_TURNO.map((campo) => (
                <Controller
                  key={campo.name}
                  control={form.control}
                  name={campo.name}
                  render={({ field }) => (
                    <Field>
                      <FieldLabel>{campo.label}</FieldLabel>
                      <FieldContent>
                        <Input type="time" {...field} />
                        <FieldDescription className="text-xs">{campo.descripcion}</FieldDescription>
                        <FieldError errors={[form.formState.errors[campo.name]]} />
                      </FieldContent>
                    </Field>
                  )}
                />
              ))}
            </div>
          </FieldGroup>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <BotonGuardar etiqueta="Crear turno" enviando={crear.isPending} />
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

// ── Años escolares ───────────────────────────────────────────────────────

function AniosTab() {
  const { data, isLoading, isError, refetch } = useAniosEscolares()
  const crud = useCrudAniosEscolares()
  const puedeCrear = usePuede("ANIOS_ESCOLARES", "CREAR")
  const puedeActualizar = usePuede("ANIOS_ESCOLARES", "ACTUALIZAR")
  const puedeEliminar = usePuede("ANIOS_ESCOLARES", "ELIMINAR")
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editando, setEditando] = useState<AnioEscolarResponse | null>(null)

  const eliminarConToast = useEliminarConToast()

  // Años ya registrados, para deshabilitarlos en el selector del diálogo y no
  // chocar contra el UNIQUE de la tabla.
  const aniosExistentes = useMemo(
    () => (data ?? []).map((a) => a.anio),
    [data]
  )

  function handleEliminar(anio: AnioEscolarResponse) {
    return eliminarConToast(crud.eliminar.mutateAsync, {
      id: anio.idAnio,
      mensaje: `Año escolar ${anio.anio} eliminado`,
    })
  }

  return (
    <Card>
      <CardContent className="flex flex-col gap-4 p-4">
        <HeaderSeccion
          titulo="Años escolares"
          descripcion="Un año por vez puede estar vigente; los demás quedan por comenzar o cerrados al vencer su fecha de fin."
          acciones={
            <BotonNuevo
              texto="Nuevo año escolar"
              puedeCrear={puedeCrear}
              onClick={() => {
                setEditando(null)
                setDialogOpen(true)
              }}
            />
          }
        />
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader appearance="soft-gray">
              <TableRow>
                <TableHead className="text-center">Año</TableHead>
                <TableHead className="text-center">Inicio</TableHead>
                <TableHead className="text-center">Fin</TableHead>
                <TableHead className="text-center">Estado</TableHead>
                <TableHead className="text-center">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? <FilasCargando columnas={5} /> : isError ? <MensajeSinDatos columnas={5} mensaje="No se pudo cargar. Recarga la pantalla." /> : !data?.length ? <MensajeSinDatos columnas={5} mensaje="Aún no hay años escolares." /> : data.map((anio) => (
                <TableRow key={anio.idAnio}>
                  <TableCell className="text-center font-medium">{anio.anio}</TableCell>
                  <TableCell className="text-center text-xs">{anio.fechaInicio || "—"}</TableCell>
                  <TableCell className="text-center text-xs">{anio.fechaFin || "—"}</TableCell>
                  <TableCell className="text-center"><AnioBadge estado={anio.estado} /></TableCell>
                  <TableCell className="text-center"><AccionesFila tooltipEditar="Editar año escolar" tooltipEliminar="Eliminar año escolar" className="justify-center" puedeActualizar={puedeActualizar && anio.estado !== ESTADO_ANIO.CERRADO} puedeEliminar={puedeEliminar} onEditar={() => { setEditando(anio); setDialogOpen(true) }} onEliminar={() => handleEliminar(anio)} tituloEliminar="Eliminar año escolar" descripcionEliminar={`¿Seguro que quieres eliminar el año ${anio.anio}?`} ariaEditar={`Editar año ${anio.anio}`} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        {isError && <BotonReintentar refetch={refetch} />}
        <AnioDialog open={dialogOpen} onOpenChange={setDialogOpen} anio={editando} anios={data} aniosExistentes={aniosExistentes} crear={crud.crear} actualizar={crud.actualizar} />
      </CardContent>
    </Card>
  )
}

function AnioBadge({ estado }: { estado: number }) {
  if (estado === ESTADO_ANIO.VIGENTE) return <Badge variant="success">Vigente</Badge>
  if (estado === ESTADO_ANIO.POR_COMENZAR)
    return <Badge variant="warning">Por comenzar</Badge>
  return <Badge variant="outline">Cerrado</Badge>
}

// La fecha de fin debe ser estrictamente posterior a la de inicio (misma regla
// que validarFechas en AnioEscolarService). Se resuelve en UTC para que un
// desfase de zona horaria no reste un día.
function diaSiguiente(iso: string | undefined): string | undefined {
  if (!iso) return undefined
  const d = new Date(`${iso}T00:00:00Z`)
  if (Number.isNaN(d.getTime())) return undefined
  d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}

/**
 * Años ofrecidos por el selector: solo el año actual y el siguiente, los dos
 * que el backend admite al crear. Recalculados en cada apertura para que la
 * lista no envejezca.
 *
 * El `extra` es el año que se está editando: si es un año ya pasado sigue
 * apareciendo, aunque quede fuera del rango, para no editar a ciegas. El
 * backend no lo restringe al actualizar, solo al crear.
 */
function aniosSugeridos(anioEnEdicion?: string): number[] {
  const actual = new Date().getFullYear()
  const rango = Array.from({ length: 2 }, (_, i) => actual + i)
  const extra = anioEnEdicion && /^\d{4}$/.test(anioEnEdicion) ? [Number(anioEnEdicion)] : []
  return [...new Set([...rango, ...extra])].sort((a, b) => a - b)
}

function AnioDialog({
  open,
  onOpenChange,
  anio,
  anios,
  aniosExistentes,
  crear,
  actualizar,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  anio?: AnioEscolarResponse | null
  anios: AnioEscolarResponse[] | undefined
  aniosExistentes: string[]
  crear: ReturnType<typeof useCrudAniosEscolares>["crear"]
  actualizar: ReturnType<typeof useCrudAniosEscolares>["actualizar"]
}) {
  const esEdicion = !!anio
  const cambiarEstado = useCambiarEstadoAnioEscolar()
  // Por si la base tiene un año con caracteres raros, se muestra ya limpio
  // en vez de obligar a corregirlo a mano.
  // Primitivos y no el objeto: un refetch de React Query devuelve una referencia
  // nueva y con el objeto en las deps el reset se dispararía mientras se escribe.
  const anioTexto = (anio?.anio ?? "").replace(/\D/g, "").slice(0, 4)
  const fechaInicioInicial = anio?.fechaInicio ?? ""
  const fechaFinInicial = anio?.fechaFin ?? ""
  // Un CERRADO no vuelve a abrir: el selector de estado queda deshabilitado y su
  // valor no se manda en el submit, porque cambiarlo es una transición prohibida
  // y además el backend rechaza la edición de un cerrado completo.
  const estadoInicial = anio?.estado ?? ESTADO_ANIO.POR_COMENZAR
  const cerrado = estadoInicial === ESTADO_ANIO.CERRADO
  // Al activar un vigente se cierra el anterior en la misma transacción. El
  // relevo no se puede deshacer, así que se pide confirmación antes de enviar.
  const [confirmarRelevo, setConfirmarRelevo] = useState(false)
  const [pendiente, setPendiente] = useState<AnioEscolarValues | null>(null)
  const form = useForm<AnioEscolarValues>({
    resolver: zodResolver(anioEscolarSchema),
    defaultValues: {
      anio: anioTexto,
      estado: estadoInicial,
      fechaInicio: fechaInicioInicial,
      fechaFin: fechaFinInicial,
    },
  })

  // El selector de fin no puede ofrecer fechas anteriores al día siguiente
  // del inicio. Sin fecha de inicio no hay mínimo y se puede elegir cualquiera.
  // useWatch en vez de form.watch: watch() no se puede memoizar y hace que React
  // Compiler se salte el componente entero.
  const anioSeleccionado = useWatch({ control: form.control, name: "anio" })
  const fechaInicio = useWatch({ control: form.control, name: "fechaInicio" })
  const estadoForm = useWatch({ control: form.control, name: "estado" })
  const minFechaFin = diaSiguiente(fechaInicio)

  // El vigente que se cerraría al guardar. Se excluye el propio año en edición:
  // re-guardar un vigente que ya lo es no releva a nadie, así que no debe pedir
  // confirmación. En alta (anio == null) cualquier vigente cuenta como otro.
  const vigenteQueSeCierra = useMemo(
    () =>
      (anios ?? []).find(
        (a) =>
          a.estado === ESTADO_ANIO.VIGENTE && a.idAnio !== anio?.idAnio
      ),
    [anios, anio?.idAnio]
  )

  // El calendario se acota al año escolar elegido y al anterior: estas fechas
  // son el periodo lectivo, no el de matrícula, pero el periodo sí puede empezar
  // en diciembre del año previo al que se está matriculando.
  const rango = useMemo(
    () =>
      /^\d{4}$/.test(anioSeleccionado)
        ? rangoLectivo(anioSeleccionado)
        : undefined,
    [anioSeleccionado]
  )

  // Cambiar el año mueve el rango admitido y deja obsoletas las fechas ya
  // elegidas: el calendario las mostraría seleccionadas pero deshabilitadas, sin
  // forma de ver ni de corregir el error. Se limpian en vez de dejarse.
  // Excepción: con la fechaInicio congelada no se toca, aunque quede fuera del
  // rango nuevo; si se limpiara en silencio, el backend rechazaría después el
  // guardado con un mensaje que no explica nada. La fechaFin sigue saneándose.
  const saneaFechasAlCambiarAnio = useCallback(
    (nuevoAnio: string) => {
      if (!/^\d{4}$/.test(nuevoAnio)) return
      const { min, max } = rangoLectivo(nuevoAnio)
      const dentro = (fecha: string) => fecha !== "" && fecha >= min && fecha <= max
      const inicio = form.getValues("fechaInicio") ?? ""
      const fin = form.getValues("fechaFin") ?? ""
      const congelada =
        form.getValues("estado") === ESTADO_ANIO.VIGENTE ||
        (esEdicion && anio?.estado === ESTADO_ANIO.VIGENTE)
      // Un por comenzar no admite inicio el 31/12 ni fin fuera del año elegido.
      const porComenzar = form.getValues("estado") === ESTADO_ANIO.POR_COMENZAR
      const nuevoInicio =
        (congelada || dentro(inicio)) && !(porComenzar && inicio === `${nuevoAnio}-12-31`) ? inicio : ""
      // El fin solo sobrevive si el inicio sobrevivió y sigue siendo posterior.
      const nuevoFin =
        nuevoInicio && dentro(fin) && fin > nuevoInicio && (!porComenzar || fin.startsWith(`${nuevoAnio}-`))
          ? fin
          : ""
      if (nuevoInicio !== inicio) form.setValue("fechaInicio", nuevoInicio)
      if (nuevoFin !== fin) form.setValue("fechaFin", nuevoFin)
    },
    [form, esEdicion, anio?.estado]
  )

  // Los años ya registrados se deshabilitan para no chocar contra el UNIQUE de
  // la tabla. El que se está editando sí queda habilitado.
  const aniosUsados = useMemo(
    () => new Set(aniosExistentes.filter((a) => a !== anio?.anio)),
    [aniosExistentes, anio?.anio]
  )

  // Regla 1: no se puede crear un año nuevo mientras exista otro esperando en
  // «por comenzar»: primero hay que promover el pendiente a vigente y recién
  // entonces se registra el siguiente. El backend aplica la misma regla en
  // create(), así que el bloqueo del diálogo solo evita el viaje de ida.
  const anioPendiente = useMemo(
    () =>
      (anios ?? [])
        .filter((a) => a.estado === ESTADO_ANIO.POR_COMENZAR)
        .sort((a, b) => (a.anio > b.anio ? 1 : -1))[0],
    [anios]
  )
  const bloqueoCreacion = !esEdicion && !!anioPendiente

  // Regla 2: un año futuro no se activa como vigente hasta que el calendario
  // llegue a su valor (espejo de validarVigenteSegunCalendario del backend).
  const anioCalendario = new Date().getFullYear()
  const vigenteFuturo =
    /^\d{4}$/.test(anioSeleccionado) && Number(anioSeleccionado) > anioCalendario

  // Regla 3: la fecha de inicio de un vigente se congela. Bloquea en cuanto el
  // usuario marca Vigente en el formulario —si vuelve a Por comenzar antes de
  // guardar se rehabilita— y también al abrir un año que ya era vigente, caso
  // en el que no se desbloquea aunque se mueva el radio. El backend aplica la
  // misma regla en update().
  const yaEraVigente = esEdicion && estadoInicial === ESTADO_ANIO.VIGENTE
  const fechaInicioBloqueada = yaEraVigente || estadoForm === ESTADO_ANIO.VIGENTE

  // Regla 4: un por comenzar no puede iniciar antes de hoy, así que los días
  // pasados quedan deshabilitados en el calendario (espejo de
  // validarInicioPorComenzarNoPasado del backend). El vigente no cambia.
  const hoy = fechaHoyISO()
  const esPorComenzar = estadoForm === ESTADO_ANIO.POR_COMENZAR
  const minFechaInicio = esPorComenzar
    ? rango?.min && rango.min > hoy ? rango.min : hoy
    : rango?.min

  // Regla 5: el fin de un por comenzar cae dentro del año elegido y nunca en
  // un día pasado (espejo de validarFinEnElAnio). Por eso el inicio llega como
  // máximo al 30/12: así siempre queda al menos un día para el fin.
  const maxFechaInicio = esPorComenzar && rango ? `${anioSeleccionado}-12-30` : rango?.max
  const minFechaFinCalendario = esPorComenzar
    ? [rango ? `${anioSeleccionado}-01-01` : undefined, hoy, minFechaFin]
        .filter((f): f is string => !!f)
        .reduce((a, b) => (a > b ? a : b))
    : minFechaFin ?? rango?.min

  useResetAlAbrir(
    open,
    form,
    { anio: anioTexto, estado: estadoInicial, fechaInicio: fechaInicioInicial, fechaFin: fechaFinInicial },
    [anioTexto, estadoInicial, fechaInicioInicial, fechaFinInicial]
  )

  async function guardar(values: AnioEscolarValues) {
    const { estado, ...datos } = values
    await guardarConToast(async () => {
      if (esEdicion && anio) {
        // Primero fechas y luego estado. El estado viaja por su PATCH porque
        // activar un VIGENTE cierra el anterior en la misma transacción y eso
        // no lo resuelve el update general. Con el PATCH delante, promover a
        // vigente en este mismo guardado dejaría el año vigente antes del PUT y
        // la congelación de fechaInicio rechazaría la fecha recién elegida.
        await actualizar.mutateAsync({ id: anio.idAnio, data: datos })
        if (!cerrado && estado !== anio.estado) {
          await cambiarEstado.mutateAsync({ idAnio: anio.idAnio, estado })
        }
      } else {
        await crear.mutateAsync({ ...datos, estado })
      }
      toast.success(esEdicion ? "Año escolar actualizado" : "Año creado")
      setPendiente(null)
      onOpenChange(false)
    })
  }

  // El submit no guarda de inmediato si va a cerrar otro vigente: guarda los
  // valores y abre la confirmación, que al confirmar llama a guardar.
  function onSubmit(values: AnioEscolarValues) {
    const activaVigente = values.estado === ESTADO_ANIO.VIGENTE
    if (activaVigente && vigenteQueSeCierra) {
      setPendiente(values)
      setConfirmarRelevo(true)
      return
    }
    return guardar(values)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="md" scroll="sticky">
        <DialogHeader><DialogTitle className="text-lg font-semibold tracking-tight">{esEdicion ? "Editar año escolar" : "Nuevo año escolar"}</DialogTitle></DialogHeader>
        <DialogBody className="flex flex-col gap-5">
        {bloqueoCreacion && anioPendiente && (
          <div className="flex gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-900 dark:border-amber-700/50 dark:bg-amber-500/10 dark:text-amber-300">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <p className="text-sm">
              No se puede crear un nuevo año mientras el año {anioPendiente.anio} siga en
              estado «Por comenzar». Cambia el año {anioPendiente.anio} a Vigente para poder
              crear el siguiente.
            </p>
          </div>
        )}
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5" noValidate>
          <FieldGroup>
            <Controller
              control={form.control}
              name="anio"
              render={({ field }) => {
                // El error y la descripción dicen lo mismo, así que cuando hay
                // error la descripción se oculta: el bloque de abajo no crece y
                // el motivo queda como único texto a leer.
                const error = form.formState.errors.anio
                return (
                  <Field>
                    <FieldLabel>Año</FieldLabel>
                    <FieldContent>
                      <Select
                        value={field.value || null}
                        onValueChange={(valor) => {
                          field.onChange(valor ?? "")
                          if (valor) saneaFechasAlCambiarAnio(valor)
                        }}
                      >
                        <SelectTrigger
                          className="w-full"
                          aria-invalid={error ? true : undefined}
                        >
                          <SelectValue>{field.value || "Selecciona"}</SelectValue>
                        </SelectTrigger>
                        {/* Sin props: SelectContent ya usa por defecto
                            alignItemWithTrigger={false}, align="start" y
                            sideOffset={0} (components/ui/select.tsx), así que la
                            lista cuelga debajo del trigger en vez de alinear el
                            ítem elegido a la altura del valor. */}
                        <SelectContent>
                          <SelectGroup>
                            {aniosSugeridos(anio?.anio).map((valor) => (
                              <SelectItem
                                key={valor}
                                value={String(valor)}
                                disabled={aniosUsados.has(String(valor))}
                              >
                                {valor}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                      {!error && (
                        <FieldDescription className="text-xs">
                          {anioSeleccionado
                            ? "Las fechas se limitan al año seleccionado."
                            : "Elige el año para habilitar las fechas."}
                        </FieldDescription>
                      )}
                      <FieldError errors={[error]} />
                    </FieldContent>
                  </Field>
                )
              }}
            />
            <Controller
              control={form.control}
              name="estado"
              render={({ field }) => (
                <FieldSet disabled={cerrado || bloqueoCreacion}>
                  <FieldLegend>Estado del año</FieldLegend>
                  <FieldDescription className="mb-2 -mt-2 text-xs">
                    {cerrado
                      ? "Este año está cerrado y no admite cambios de estado."
                      : bloqueoCreacion
                        ? `El año ${anioPendiente?.anio} sigue esperando en «Por comenzar»: promuévelo a Vigente para poder crear un nuevo año.`
                        : vigenteFuturo
                          ? `El año ${anioSeleccionado} solo se podrá marcar como vigente cuando la fecha calendario llegue al ${anioSeleccionado}.`
                          : "Al activar uno vigente, el anterior se cierra automáticamente."}
                  </FieldDescription>
                  <RadioGroup
                    disabled={cerrado || bloqueoCreacion}
                    value={String(field.value)}
                    onValueChange={(valor) =>
                      field.onChange(
                        Number(valor) as (typeof ESTADO_ANIO)[keyof typeof ESTADO_ANIO]
                      )
                    }
                  >
                    <RadioGroupItem value={String(ESTADO_ANIO.POR_COMENZAR)}>
                      <span className="text-sm font-medium">Por comenzar</span>
                      <span className="text-xs text-muted-foreground">
                        Las clases aún no inician.
                      </span>
                    </RadioGroupItem>
                    <RadioGroupItem value={String(ESTADO_ANIO.VIGENTE)} disabled={vigenteFuturo}>
                      <span className="text-sm font-medium">Vigente</span>
                      <span className="text-xs text-muted-foreground">
                        Las clases ya están en curso.
                      </span>
                    </RadioGroupItem>
                  </RadioGroup>
                  <FieldError errors={[form.formState.errors.estado]} />
                </FieldSet>
              )}
            />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Controller
                control={form.control}
                name="fechaInicio"
                render={({ field }) => (
                  <SelectorFecha
                    label="Fecha de inicio"
                    value={field.value ?? ""}
                    onChange={(valor) => {
                      field.onChange(valor)
                      // Si el inicio se mueve más allá del fin ya elegido,
                      // ese fin queda obsoleto: se limpia para no dejarlo inválido.
                      const min = diaSiguiente(valor)
                      const finActual = form.getValues("fechaFin")
                      if (valor && min && finActual && finActual < min) {
                        form.setValue("fechaFin", "")
                      }
                    }}
                    descripcion={
                      fechaInicioBloqueada
                        ? "El año vigente no admite cambios en su fecha de inicio."
                        : "Inicio del periodo escolar."
                    }
                    deshabilitado={fechaInicioBloqueada}
                    min={minFechaInicio}
                    max={maxFechaInicio}
                    error={form.formState.errors.fechaInicio}
                  />
                )}
              />
              <Controller
                control={form.control}
                name="fechaFin"
                render={({ field }) => (
                  <SelectorFecha
                    label="Fecha de fin"
                    value={field.value ?? ""}
                    onChange={field.onChange}
                    descripcion="Fin del periodo escolar."
                    min={minFechaFinCalendario}
                    max={rango?.max}
                    error={form.formState.errors.fechaFin}
                  />
                )}
              />
            </div>
          </FieldGroup>
          <DialogFooter><DialogTrigger render={<Button variant="outline" />}>Cancelar</DialogTrigger><BotonGuardar etiqueta={esEdicion ? "Guardar cambios" : "Crear año"} enviando={crear.isPending || actualizar.isPending || cambiarEstado.isPending} disabled={bloqueoCreacion} /></DialogFooter>
        </form>
        {/* El relevo se confirma después de que el formulario ya validó: por eso
            va controlado, fuera del <form>, y no como un trigger más. */}
        {pendiente && (
          <ConfirmarEliminar
            open={confirmarRelevo}
            onOpenChange={setConfirmarRelevo}
            titulo={`Activar el año ${pendiente.anio} como vigente`}
            descripcion={`Al guardar, el año ${vigenteQueSeCierra?.anio} se cerrará automáticamente porque solo puede haber un año vigente. Esta acción no se puede deshacer.`}
            onConfirm={async () => {
              await guardar(pendiente)
            }}
            textoBoton="Activar como vigente"
            variantConfirmar="default"
          />
        )}
        </DialogBody>
      </DialogContent>
    </Dialog>
  )
}

// ── Aula dialog ──────────────────────────────────────────────────────────

// Prevención antes de validación: vacío → sin valor; lo que se teclee queda en
// enteros de hasta 50 y no puede superar el máximo. Si el número se pasa, el
// valor se corta en 50 en lugar de esperar a que el schema lo rechace.
function parsearCapacidad(valor: string): number | undefined {
  if (valor === "") return undefined
  const numero = Number(valor)
  if (Number.isNaN(numero)) return undefined
  return Math.min(CAPACIDAD_MAX, Math.trunc(numero))
}

function mensajeInactivacion(aula: AulaResponse | null | undefined, detalle?: AulaResponse) {
  const secciones = detalle?.seccionesVigentes ?? []
  const horarios = detalle?.horariosVigentesPorAnio ?? {}
  const partes: string[] = []
  if (secciones.length) {
    partes.push(
      secciones.length === 1
        ? `es el salón de ${secciones[0].nivel} ${secciones[0].grado} ${secciones[0].seccion} (${secciones[0].turno}, ${secciones[0].anio})`
        : `es el salón de ${secciones.length} secciones vigentes`
    )
  }
  const totalClases = Object.values(horarios).reduce((total, cantidad) => total + cantidad, 0)
  if (totalClases) {
    const porAnio = Object.entries(horarios)
      .sort(([anioA], [anioB]) => anioB.localeCompare(anioA))
      .map(([anio, cantidad]) => `${anio}: ${cantidad}`)
      .join(", ")
    partes.push(`tiene ${totalClases} ${totalClases === 1 ? "clase programada" : "clases programadas"} (${porAnio})`)
  }
  if (!partes.length) partes.push("tiene asignaciones vigentes")
  return `No se puede inactivar «${aula?.nombre ?? "el aula"}» porque ${partes.join(" y ")}. Cambia el salón en Secciones o quita esas clases en Horarios antes de inactivarla.`
}

function AulaDialog({
  open,
  onOpenChange,
  aula,
  nombresEnUso,
  crear,
  actualizar,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  aula?: AulaResponse | null
  nombresEnUso: string[]
  crear: ReturnType<typeof useCrudAulas>["crear"]
  actualizar: ReturnType<typeof useCrudAulas>["actualizar"]
}) {
  const esEdicion = !!aula
  const { data: detalle, isError: errorDetalle, refetch } = useAula(aula ? aula.idAula : null)
  // Primitivos y no el objeto: un refetch de React Query devuelve una referencia
  // nueva y con el objeto en las deps el reset se dispararía mientras se escribe.
  const nombre = aula?.nombre ?? ""
  const capacidad = aula?.capacidad ?? undefined
  const tipo = aula?.tipo ?? "SALON"
  // Un salón que ya es de una sección no cambia de tipo (el backend lo rechaza).
  const tipoBloqueado = !!aula && aula.tipo === "SALON" && aula.secciones.length > 0
  const accesoId = aula?.accesoId ?? ACCESO.ACTIVO
  const detalleVerificado = !!detalle && typeof detalle.tieneAsignacionesVigentes === "boolean"
  const inactivacionBloqueada = !!detalle && detalle.tieneAsignacionesVigentes === true
  const estadoDeshabilitado = esEdicion && !detalleVerificado
  const mensajeErrorDetalle = "No se pudo verificar el uso actual del aula. Reintenta antes de cambiar su estado."
  const ocupacionActual = detalle?.ocupacionActual
  const ocupacionVerificada = typeof ocupacionActual === "number"
  const detalleInactivacion = mensajeInactivacion(aula, detalle)
  // La lista de nombres llega filtrada desde AulasTab; el schema se rearma
  // cuando cambia, por lo que crear y editar comparan contra lo que corresponde.
  const schema = useMemo(
    () => crearAulaSchema(nombresEnUso, { capacidadActual: aula?.capacidad, ocupacionActual }),
    [nombresEnUso, aula?.capacidad, ocupacionActual]
  )
  const form = useForm<AulaValues>({
    resolver: zodResolver(schema),
    // Con onChange el duplicado y el resto de reglas se avisan mientras se
    // escribe, sin esperar a pulsar Guardar.
    mode: "onChange",
    defaultValues: { nombre, capacidad, tipo, accesoId },
  })

  useResetAlAbrir(
    open,
    form,
    { nombre, capacidad, tipo, accesoId },
    [nombre, capacidad, tipo, accesoId]
  )

  async function onSubmit(values: AulaValues) {
    const intentaInactivar = esEdicion && values.accesoId === ACCESO.INACTIVO && aula?.accesoId !== ACCESO.INACTIVO
    if (intentaInactivar && !detalleVerificado) {
      toast.error(errorDetalle ? mensajeErrorDetalle : "Aún se está verificando el uso del aula. Espera antes de inactivarla.")
      return
    }
    if (inactivacionBloqueada && values.accesoId === ACCESO.INACTIVO) {
      toast.error(detalleInactivacion)
      return
    }
    await guardarConToast(async () => {
      if (esEdicion && aula) await actualizar.mutateAsync({ id: aula.idAula, data: values })
      else await crear.mutateAsync(values)
      toast.success(esEdicion ? "Aula actualizada" : "Aula creada")
      onOpenChange(false)
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90dvh] flex-col overflow-hidden sm:max-w-md">
        <DialogHeader className="shrink-0"><DialogTitle className="text-lg font-semibold tracking-tight">{esEdicion ? "Editar aula" : "Nueva aula"}</DialogTitle></DialogHeader>
        <form onSubmit={form.handleSubmit(onSubmit)} className="flex min-h-0 flex-1 flex-col gap-4" noValidate>
          <div className="min-h-0 flex-1 overflow-y-auto py-1 pr-1">
            <FieldGroup className="gap-4">
            <Controller control={form.control} name="nombre" render={({ field }) => (<Field><FieldLabel>Nombre del aula</FieldLabel><FieldContent><Input placeholder="Aula 101" autoFocus maxLength={LIMITE_NOMBRE_AULA} {...field} onChange={(e) => field.onChange(sanitizarNombreAula(e.target.value))} /><FieldError errors={[form.formState.errors.nombre]} /></FieldContent></Field>)} />
            <Controller
              control={form.control}
              name="capacidad"
              render={({ field }) => (
                <Field>
                  <FieldLabel>Capacidad</FieldLabel>
                  <FieldContent>
                    <Input type="number" min={String(CAPACIDAD_MIN)} max={String(CAPACIDAD_MAX)} placeholder="30" value={field.value ?? ""} onChange={(e) => field.onChange(parsearCapacidad(e.target.value))} />
                    <FieldDescription className="text-xs">Obligatorio. Entre {CAPACIDAD_MIN} y {CAPACIDAD_MAX} asientos.</FieldDescription>
                    {esEdicion && ocupacionVerificada && (
                      <FieldDescription className="text-xs">
                        Ocupación actual: {ocupacionActual} {ocupacionActual === 1 ? "alumno matriculado" : "alumnos matriculados"}. No se puede bajar de {ocupacionActual}.
                      </FieldDescription>
                    )}
                    {esEdicion && !ocupacionVerificada && detalle && (
                      <div className="mt-1 flex flex-wrap items-center gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 p-2 text-xs text-amber-950 dark:text-amber-200">
                        <span>No se pudo verificar la ocupación actual del aula.</span>
                        <BotonReintentar refetch={refetch} />
                      </div>
                    )}
                    <FieldError errors={[form.formState.errors.capacidad]} />
                  </FieldContent>
                </Field>
              )}
            />
            <Controller
              control={form.control}
              name="tipo"
              render={({ field }) => (
                <Field>
                  <FieldLabel>Tipo de aula</FieldLabel>
                  <FieldContent>
                    <RadioGroup
                      value={field.value}
                      onValueChange={(valor) => field.onChange(valor as TipoAula)}
                      disabled={tipoBloqueado}
                    >
                      {TIPOS_AULA.map((t) => (
                        <RadioGroupItem key={t.value} value={t.value}>
                          <span className="text-sm font-medium">{t.label}</span>
                          <span className="text-xs text-muted-foreground">{t.ayuda}</span>
                        </RadioGroupItem>
                      ))}
                    </RadioGroup>
                    {tipoBloqueado && aula && (
                      <div className="mt-1 flex gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-950 dark:text-amber-200">
                        <Lock className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
                        <div className="space-y-2">
                          <p className="font-medium leading-tight">
                            El tipo no se puede cambiar
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {aula.nombre} es el salón de {aula.secciones.length === 1 ? "esta sección" : "estas secciones"}. Para cambiar su tipo, primero asígnales otro salón en Secciones.
                          </p>
                          <details className="group text-xs text-muted-foreground">
                            <summary className="w-fit cursor-pointer font-medium">
                              Ver {aula.secciones.length === 1 ? "la sección asignada" : `las ${aula.secciones.length} secciones asignadas`}
                            </summary>
                            <SeccionesDelSalon secciones={aula.secciones} conAnio className="mt-1 gap-x-2 gap-y-1" />
                          </details>
                        </div>
                      </div>
                    )}
                  </FieldContent>
                </Field>
              )}
            />
            {esEdicion && (
              <Controller
                control={form.control}
                name="accesoId"
                render={({ field }) => (
                  <Field>
                    <FieldLabel>Estado</FieldLabel>
                    <FieldContent>
                      <CampoAcceso
                        value={field.value}
                        onChange={field.onChange}
                        disabled={estadoDeshabilitado}
                        deshabilitarInactivo={inactivacionBloqueada}
                      />
                      {estadoDeshabilitado && !errorDetalle && (
                        <FieldDescription className="text-xs">
                          Cargando el uso actual del aula…
                        </FieldDescription>
                      )}
                      {errorDetalle && (
                        <div className="mt-1 flex flex-wrap items-center gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-2 text-xs text-destructive">
                          <span>{mensajeErrorDetalle}</span>
                          <BotonReintentar refetch={refetch} />
                        </div>
                      )}
                      {inactivacionBloqueada && (
                        <div className="mt-1 flex gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 p-2 text-xs text-amber-950 dark:text-amber-200">
                          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
                          <div className="space-y-1">
                            <p className="font-medium">No se puede inactivar este aula</p>
                            <p className="text-muted-foreground">{detalleInactivacion}</p>
                            {(detalle?.seccionesVigentes?.length ?? 0) > 0 && (
                              <SeccionesDelSalon
                                secciones={detalle?.seccionesVigentes ?? []}
                                conAnio
                                className="gap-x-2 gap-y-1"
                              />
                            )}
                          </div>
                        </div>
                      )}
                    </FieldContent>
                  </Field>
                )}
              />
            )}
            </FieldGroup>
          </div>
          <DialogFooter className="shrink-0"><DialogTrigger render={<Button variant="outline" />}>Cancelar</DialogTrigger><BotonGuardar etiqueta={esEdicion ? "Guardar cambios" : "Crear aula"} enviando={crear.isPending || actualizar.isPending} /></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
