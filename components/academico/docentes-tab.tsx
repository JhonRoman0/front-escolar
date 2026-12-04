"use client"

import { ACCESO, docentesApi } from "@/lib/api/academico"
import { useValidarDniPersona } from "@/hooks/use-validar-dni-persona"

import { useEffect, useMemo, useState } from "react"
import { toast } from "sonner"
import { FileDown, Loader2, Lock, Pencil, Trash2 } from "lucide-react"
import { zodResolver } from "@hookform/resolvers/zod"
import { Controller, useForm } from "react-hook-form"

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { Card, CardContent } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Field, FieldContent, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field"
import { coincideBusqueda, tokensBusqueda } from "@/lib/busqueda"
import { nacimientoMaximoAdulto } from "@/lib/edades"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

import { ConfirmarEliminar } from "@/components/seguridad/confirmar-eliminar"
import { EstadoBadge } from "@/components/seguridad/estado-badge"
import {
  CampoAcceso,
  FilasCargando,
  MensajeSinDatos,
} from "@/components/shared/table-helpers"
import { BloqueFoto } from "@/components/shared/bloque-foto"
import { CampoChip } from "@/components/shared/campo-chip"
import { casillaTrasCambiarCorreo, CampoRestablecerContrasena } from "@/components/shared/campo-restablecer-contrasena"
import { CamposNombres } from "@/components/shared/campos-nombres"
import { TarjetaSeccion } from "@/components/shared/tarjeta-seccion"
import { BuscadorTabla } from "@/components/shared/buscador-tabla"
import { BotonLimpiarFiltros } from "@/components/shared/boton-limpiar-filtros"
import { FilterSelect } from "@/components/shared/filter-select"
import { paginarFilas, TablaPaginacion } from "@/components/shared/paginacion-tabla"
import {
  useActualizarDocente,
  useDocentes,
  useEliminarDocente,
  useEliminarFotoDocente,
  useGradosAcademicos,
  useNiveles,
  useSubirFotoDocente,
  useTiposContrato,
} from "@/hooks/use-academico"
import { useConsultarDni } from "@/hooks/use-reniec"
import { useDebouncedValue } from "@/hooks/use-debounce"
import type {
  DocenteRequest,
  DocenteResponse,
} from "@/lib/api/academico"
import { crearDocenteSchema, type DocenteValues } from "@/lib/schemas/academico"
import { CampoDni } from "@/components/shared/campo-dni"
import { usePuede } from "@/hooks/use-permisos"
import { reportesApi } from "@/lib/api/reportes"
import { descargarTabla, tablaDocentes, type FormatoReporte } from "@/lib/reportes/tablas"
import { ReporteModal } from "@/components/reportes/reporte-modal"


const ESTADO_OPCIONES = [
  { value: "1", label: "Activo" },
  { value: "3", label: "Inactivo" },
]

export default function DocentesTab() {
  const { data, isLoading, isError, refetch } = useDocentes()
  const eliminar = useEliminarDocente()
  const { data: tiposContrato = [] } = useTiposContrato()
  const { data: niveles = [] } = useNiveles()
  const puedeActualizar = usePuede("DOCENTES", "ACTUALIZAR")
  const puedeEliminar = usePuede("DOCENTES", "ELIMINAR")
  const puedeExportar = usePuede("DOCENTES", "IMPRIMIR_EXPORTAR")

  const [page, setPage] = useState(0)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [docentePorEliminar, setDocentePorEliminar] = useState<number | null>(null)
  const [editando, setEditando] = useState<DocenteResponse | null>(null)
  const [reporteOpen, setReporteOpen] = useState(false)
  const [busqueda, setBusqueda] = useState("")
  const [filtroEstado, setFiltroEstado] = useState("")
  const [filtroTipoContrato, setFiltroTipoContrato] = useState("")
  const [filtroNivel, setFiltroNivel] = useState("")
  const [reporteContrato, setReporteContrato] = useState("")
  const [reporteNivel, setReporteNivel] = useState("")
  const [reporteEstado, setReporteEstado] = useState("")
  const busquedaDebounced = useDebouncedValue(busqueda, 400)

  const opcionesContrato = useMemo(
    () =>
      tiposContrato.map((t) => ({
        value: String(t.idTipoContrato),
        label: t.nombre,
      })),
    [tiposContrato]
  )

  const opcionesNivel = useMemo(
    () =>
      niveles.map((n) => ({
        value: String(n.idNivel),
        label: n.nombre,
      })),
    [niveles]
  )

  const hayFiltros =
    busquedaDebounced.trim() !== "" ||
    filtroEstado !== "" ||
    filtroTipoContrato !== "" ||
    filtroNivel !== ""

  const docentesFiltrados = useMemo(() => {
    const tokens = tokensBusqueda(busquedaDebounced)
    return (data ?? []).filter((d) => {
      if (filtroEstado && String(d.accesoId) !== filtroEstado) return false
      if (filtroTipoContrato && String(d.tipoContratoId) !== filtroTipoContrato)
        return false
      if (filtroNivel && !d.niveles.some((n) => String(n.idNivel) === filtroNivel))
        return false
      return coincideBusqueda(
        [
          `${d.nombre} ${d.apellidoPat} ${d.apellidoMat}`,
          d.codigo,
          d.documentoIdentidad,
        ],
        tokens
      )
    })
  }, [
    data,
    busquedaDebounced,
    filtroEstado,
    filtroTipoContrato,
    filtroNivel,
  ])

  const datosPaginacion = paginarFilas(docentesFiltrados, page)
  const { content: docentesPaginados, number: pagina } = datosPaginacion

  function cambiarBusqueda(valor: string) {
    setBusqueda(valor)
    setPage(0)
  }

  function cambiarEstado(valor: string) {
    setFiltroEstado(valor)
    setPage(0)
  }

  function cambiarTipoContrato(valor: string) {
    setFiltroTipoContrato(valor)
    setPage(0)
  }

  function cambiarNivel(valor: string) {
    setFiltroNivel(valor)
    setPage(0)
  }

  function limpiarFiltros() {
    setBusqueda("")
    setFiltroEstado("")
    setFiltroTipoContrato("")
    setFiltroNivel("")
    setPage(0)
  }

  async function handleDescargarReporte(
    formato: FormatoReporte,
    inicio: string,
    fin: string,
    filtros: Record<string, string>,
    contexto: { colegio: string; filtros: string[] }
  ) {
    const datos = await reportesApi.docentes(inicio, fin, filtros)
    if (datos.length === 0) {
      toast.warning("No hay docentes en el rango y filtros seleccionados")
      return
    }
    descargarTabla(formato, tablaDocentes(datos, { inicio, fin, ...contexto }))
    toast.success(`Reporte ${formato.toUpperCase()} generado (${datos.length} registros)`)
  }

  async function handleEliminar(docente: DocenteResponse) {
    try {
      await eliminar.mutateAsync(docente.idDocente)
      toast.success(
        `Docente "${docente.nombre} ${docente.apellidoPat}" eliminado`
      )
      if (docentesPaginados.length === 1 && pagina > 0) {
        setPage((p) => p - 1)
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Error al eliminar")
    }
  }

  return (
    <Card>
      <CardContent className="flex flex-col gap-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="text-[20px] font-semibold tracking-tight">Docentes</h2>
            <p className="text-[14px] leading-5 text-muted-foreground">
              Gestión de docentes y su información de contacto.
            </p>
          </div>
<div className="flex flex-wrap items-center gap-2">
            {puedeExportar && (
              <Button variant="outline" size="sm" onClick={() => {
                setReporteContrato(filtroTipoContrato)
                setReporteNivel(filtroNivel)
                setReporteEstado(filtroEstado)
                setReporteOpen(true)
              }}>
                <FileDown data-icon="inline-start" />
                Generar reporte
              </Button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <BuscadorTabla
            value={busqueda}
            onValueChange={cambiarBusqueda}
            placeholder="Buscar por nombre, DNI o código..."
            className="min-w-[200px] flex-1 max-w-[358px]"
          />
          <FilterSelect
            value={filtroEstado}
            onValueChange={cambiarEstado}
            options={ESTADO_OPCIONES}
            allLabel="Todos los estados"
            className="w-[180px]"
          />
          <FilterSelect
            value={filtroTipoContrato}
            onValueChange={cambiarTipoContrato}
            options={opcionesContrato}
            allLabel="Todos los contratos"
            className="w-[210px]"
          />
          <FilterSelect
            value={filtroNivel}
            onValueChange={cambiarNivel}
            options={opcionesNivel}
            allLabel="Todos los niveles"
            className="w-[180px]"
          />
          <BotonLimpiarFiltros visible={hayFiltros} onClick={limpiarFiltros} />
        </div>

        <div className="overflow-x-auto rounded-lg border">
          <Table>
          <TableHeader appearance="soft-gray">
            <TableRow>
              <TableHead>Docente</TableHead>
              <TableHead className="text-center">Código</TableHead>
              <TableHead>Correo</TableHead>
              <TableHead className="text-center">Contrato</TableHead>
              <TableHead>Nivel</TableHead>
              <TableHead className="text-center">Estado</TableHead>
              <TableHead className="text-center">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <FilasCargando columnas={7} />
            ) : isError ? (
              <MensajeSinDatos columnas={7} mensaje="No se pudo cargar. Recarga la pantalla." />
            ) : !docentesFiltrados.length ? (
              <MensajeSinDatos
                columnas={7}
                mensaje={
                  hayFiltros
                    ? "Sin resultados para los filtros seleccionados."
                    : "Aún no hay docentes."
                }
              />
            ) : (
              docentesPaginados.map((docente) => {
                const nombreCompleto = `${docente.nombre} ${docente.apellidoPat} ${docente.apellidoMat}`.trim()
                const iniciales = `${docente.nombre[0] ?? ""}${docente.apellidoPat[0] ?? ""}`.toUpperCase()
                return (
                  <TableRow key={docente.idDocente}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <Avatar className="h-9 w-9">
                          {docente.urlFoto ? (
                            <AvatarImage
                              src={docente.urlFoto}
                              alt={nombreCompleto}
                            />
                          ) : (
                            <AvatarFallback className="rounded-full text-xs">
                              {iniciales}
                            </AvatarFallback>
                          )}
                        </Avatar>
                        <div>
                          <p className="font-medium">{nombreCompleto}</p>
                          <p className="text-xs text-muted-foreground">
                            {docente.documentoIdentidad || "—"}
                          </p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="text-center font-mono text-xs">
                      {docente.codigo}
                    </TableCell>
                    <TableCell className="text-xs">
                      {docente.gmail || "—"}
                    </TableCell>
                    <TableCell className="text-center">
                      <Badge variant="outline">
                        {docente.tipoContratoNombre || "—"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <span className="text-xs text-muted-foreground">
                        {docente.niveles.length > 0
                          ? docente.niveles.map((n) => n.nombre).join(", ")
                          : "—"}
                      </span>
                    </TableCell>
                    <TableCell className="text-center">
                      <EstadoBadge accesoId={docente.accesoId} />
                    </TableCell>
                    <TableCell className="text-center">
                      <div className="flex justify-center gap-2">
                        {puedeActualizar && (
                          <Tooltip>
                            <TooltipTrigger
                              render={
                                <Button
                                  variant="outline"
                                  size="icon-sm"
                                  aria-label={`Editar ${nombreCompleto}`}
                                  onClick={() => {
                                    setEditando(docente)
                                    setDialogOpen(true)
                                  }}
                                />
                              }
                            >
                              <Pencil />
                            </TooltipTrigger>
                            <TooltipContent>Editar docente</TooltipContent>
                          </Tooltip>
                        )}
                        {puedeEliminar && (
                          <>
                            <Tooltip>
                              <TooltipTrigger
                                render={
                                  <Button
                                    variant="outline"
                                    size="icon-sm"
                                    aria-label={`Eliminar docente ${nombreCompleto}`}
                                    aria-haspopup="dialog"
                                    disabled={docente.accesoId !== 2}
                                    focusableWhenDisabled
                                    className="disabled:pointer-events-auto aria-disabled:opacity-50 aria-disabled:hover:bg-background aria-disabled:hover:text-inherit dark:aria-disabled:hover:bg-input/30"
                                    onClick={() => {
                                      if (docente.accesoId === 2) setDocentePorEliminar(docente.idDocente)
                                    }}
                                  />
                                }
                              >
                                <Trash2 className="text-destructive" />
                              </TooltipTrigger>
                              <TooltipContent>
                                {docente.accesoId === 2
                                  ? "Eliminar docente"
                                  : docente.accesoId == null || docente.accesoId === ACCESO.ACTIVO
                                    ? "No se puede eliminar un docente activo"
                                    : "No se puede eliminar un docente en su estado actual"}
                              </TooltipContent>
                            </Tooltip>
                            <ConfirmarEliminar
                              open={docentePorEliminar === docente.idDocente && docente.accesoId === 2}
                              onOpenChange={(open) => {
                                if (!open) setDocentePorEliminar(null)
                              }}
                              titulo="Eliminar docente"
                              descripcion={
                                docente.accesoId !== 2
                                  ? "Solo se pueden eliminar docentes INACTIVOS. Primero suspenda al docente."
                                  : `Se eliminará el acceso de "${nombreCompleto}". Esta acción no se puede deshacer.`
                              }
                              onConfirm={() => handleEliminar(docente)}
                              disabled={docente.accesoId !== 2}
                            />
                          </>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
          </Table>
        </div>

        {isError && (
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            Reintentar
          </Button>
        )}

        <TablaPaginacion data={data ? datosPaginacion : null} onPage={setPage} />

        <DocenteFormDialog
          key={editando?.idDocente ?? "nuevo"}
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          docente={editando}
        />

        <ReporteModal
          open={reporteOpen}
          onOpenChange={setReporteOpen}
          titulo="Reporte de docentes"
          descripcion="Descarga el listado de docentes del rango en PDF o Excel."
          presets={["todo", "ultimos_7", "este_mes", "personalizado"]}
          etiquetaTodo="Todos los docentes"
          filtros={[
            { id: "tipoContratoId", label: "Tipo de contrato", opciones: opcionesContrato, valor: reporteContrato, onChange: setReporteContrato },
            { id: "idNivel", label: "Nivel", opciones: niveles.map((n) => ({ value: String(n.idNivel), label: n.nombre })), valor: reporteNivel, onChange: setReporteNivel },
            { id: "idAcceso", label: "Estado", opciones: ESTADO_OPCIONES, valor: reporteEstado, onChange: setReporteEstado },
          ]}
          onDescargar={handleDescargarReporte}
        />
      </CardContent>
    </Card>
  )
}

function DocenteFormDialog({
  open,
  onOpenChange,
  docente,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  docente?: DocenteResponse | null
}) {
  const actualizar = useActualizarDocente()
  const subirFoto = useSubirFotoDocente()
  const eliminarFoto = useEliminarFotoDocente()
  const consultarDni = useConsultarDni()
  const { data: tiposContrato = [] } = useTiposContrato()
  const { data: gradosAcademicos = [] } = useGradosAcademicos()
  const { data: niveles = [] } = useNiveles()
  const esEdicion = !!docente
  const nivelesConAsignaciones = docente?.nivelesConAsignaciones ?? []

  const [fotoNueva, setFotoNueva] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(
    docente?.urlFoto ?? null
  )

  const form = useForm<DocenteValues>({
    resolver: zodResolver(crearDocenteSchema(docente?.fechaNaci)),
    defaultValues: {
      nombre: docente?.nombre ?? "",
      apellidoPat: docente?.apellidoPat ?? "",
      apellidoMat: docente?.apellidoMat ?? "",
      documentoIdentidad: docente?.documentoIdentidad ?? "",
      gmail: docente?.gmail ?? "",
      restablecerContrasena: false,
      fechaNaci: docente?.fechaNaci ?? "",
      tipoContratoId: docente?.tipoContratoId ?? null,
      fechaContratacion: docente?.fechaContratacion ?? "",
      gradoAcademicoId: docente?.gradoAcademicoId ?? null,
      niveles: docente?.niveles.map((n) => n.idNivel) ?? [],
      accesoId: docente?.accesoId ?? 1,
    },
  })

  // Este diálogo no se remonta al reabrir el mismo docente: la casilla no debe quedar marcada.
  useEffect(() => {
    if (open) form.setValue("restablecerContrasena", false)
  }, [open, form])

  function buildRequest(values: DocenteValues): DocenteRequest {
    const data: DocenteRequest = {
      nombre: values.nombre,
      apellidoPat: values.apellidoPat,
      apellidoMat: values.apellidoMat,
      documentoIdentidad: values.documentoIdentidad || null,
      gmail: values.gmail || null,
      fechaNaci: values.fechaNaci,
      tipoContratoId: values.tipoContratoId ?? null,
      gradoAcademicoId: values.gradoAcademicoId ?? null,
      niveles: values.niveles,
    }
    if (values.fechaContratacion) data.fechaContratacion = values.fechaContratacion
    if (esEdicion) {
      data.accesoId = values.accesoId
      data.restablecerContrasena = values.restablecerContrasena
    }
    return data
  }

  function handleArchivo(file: File) {
    setFotoNueva(file)
    setPreview(URL.createObjectURL(file))
  }

  async function handleQuitarFoto() {
    if (!docente) return
    try {
      await eliminarFoto.mutateAsync(docente.idUsuario)
      setPreview(null)
      setFotoNueva(null)
      toast.success("Foto eliminada")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Error al quitar la foto")
    }
  }

  const comprobacionDni = useValidarDniPersona({
    validar: (dni) => docentesApi.validarDni(dni),
    original: docente?.documentoIdentidad,
    abierta: open,
    onError: (message) => form.setError("documentoIdentidad", { message }),
    onValido: () => form.clearErrors("documentoIdentidad"),
  })

  async function handleBuscarDni() {
    const dni = form.getValues("documentoIdentidad")?.trim()
    if (!dni || !/^\d{8}$/.test(dni)) {
      toast.error("Ingresa un DNI de 8 dígitos")
      return
    }
    await comprobacionDni.ejecutarBusqueda(async (sigueVigente) => {
      if (!await comprobacionDni.comprobar(dni) || !sigueVigente()) return
      try {
        const previos = form.getValues()
        const r = await consultarDni.mutateAsync(dni)
        if (!sigueVigente() || form.getValues("documentoIdentidad") !== dni) return
        const actuales = form.getValues()
        if (actuales.nombre !== previos.nombre || actuales.apellidoPat !== previos.apellidoPat || actuales.apellidoMat !== previos.apellidoMat) return
        form.setValue("nombre", r.nombres ?? "", { shouldValidate: true })
        form.setValue("apellidoPat", r.apellidoPaterno ?? "", { shouldValidate: true })
        form.setValue("apellidoMat", r.apellidoMaterno ?? "", { shouldValidate: true })
        const mensaje = r.origen === "RENIEC" || r.origen === "CACHE" ? "Datos completados desde RENIEC" : "Datos completados automáticamente"
        toast.success(mensaje)
      } catch (error) {
        if (!sigueVigente()) return
        toast.error(error instanceof Error ? error.message : "No se pudo consultar el DNI")
      }
    })
  }

  async function onSubmit(values: DocenteValues) {
    if (!docente) return
    if (!await comprobacionDni.comprobar(values.documentoIdentidad, !!docente && docente.accesoId !== ACCESO.ACTIVO && values.accesoId === ACCESO.ACTIVO)) return
    const guardando = toast.loading("Guardando docente...")
    try {
      const actualizado = await actualizar.mutateAsync({
        id: docente.idDocente,
        data: buildRequest(values),
      })
      if (fotoNueva) {
        await subirFoto.mutateAsync({
          idUsuario: docente.idUsuario,
          file: fotoNueva,
        })
      }
      if (actualizado.credencialesEnviadas === false) {
        toast.warning("Datos guardados, pero no se pudo enviar el correo: la contraseña no se cambió.", { id: guardando })
      } else {
        toast.success(
          actualizado.credencialesEnviadas ? `Docente actualizado. Se envió una contraseña nueva a ${actualizado.gmail}` : "Docente actualizado",
          { id: guardando }
        )
      }
      onOpenChange(false)
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Error al guardar",
        { id: guardando }
      )
    }
  }

  const enviando = actualizar.isPending || subirFoto.isPending

  const iniciales = `${form.getValues("nombre")[0] ?? ""}${form.getValues("apellidoPat")[0] ?? ""}`.toUpperCase()

  return (
    <Dialog open={open} onOpenChange={(next) => { comprobacionDni.invalidar(); onOpenChange(next) }}>
      <DialogContent className="flex max-h-[85vh] flex-col sm:max-w-4xl">
        <DialogHeader className="shrink-0">
          <DialogTitle className="text-lg font-semibold tracking-tight">
            Editar docente
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(onSubmit)} className="flex min-h-0 flex-1 flex-col" noValidate>
          <FieldGroup className="min-h-0 flex-1 gap-4 overflow-y-auto">
            <TarjetaSeccion>
              <FieldSet>
                <FieldLegend>Identidad</FieldLegend>
                <div className="flex flex-col gap-4 sm:flex-row">
                  <BloqueFoto
                    preview={preview}
                    alt="Foto del docente"
                    iniciales={iniciales}
                    fallback="D"
                    hayFotoNueva={!!fotoNueva}
                    mostrarQuitar={!!(fotoNueva || (esEdicion && docente?.urlFoto))}
                    quitarDisabled={eliminarFoto.isPending}
                    notaSinFoto={esEdicion && docente && !docente.urlFoto ? "Sin foto" : null}
                    onChangeArchivo={handleArchivo}
                    onQuitar={handleQuitarFoto}
                  />
                  <div className="grid min-w-0 flex-1 gap-4">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <Controller
                        control={form.control}
                        name="documentoIdentidad"
                        render={({ field }) => (
                          <CampoDni
                            value={field.value}
                            onChange={(dni) => { comprobacionDni.invalidar(); form.clearErrors("documentoIdentidad"); field.onChange(dni) }}
                            onBlur={() => { field.onBlur(); void comprobacionDni.comprobar(field.value) }}
                            name={field.name}
                            inputRef={field.ref}
                            cargando={comprobacionDni.buscando}
                            onBuscar={handleBuscarDni}
                            error={form.formState.errors.documentoIdentidad}
                            autoFocus
                            label="DNI *"
                            placeholder="12345678"
                          />
                        )}
                      />
                      <Controller
                        control={form.control}
                        name="fechaNaci"
                        render={({ field }) => (
                          <Field>
                            <FieldLabel>Fecha de nacimiento *</FieldLabel>
                            <FieldContent>
                              <Input
                                type="date"
                                onFocus={(event) => { event.currentTarget.max = nacimientoMaximoAdulto() }}
                                max={nacimientoMaximoAdulto()}
                                {...field}
                              />
                              <FieldError errors={[form.formState.errors.fechaNaci]} />
                            </FieldContent>
                          </Field>
                        )}
                      />
                    </div>
                    <CamposNombres control={form.control} errors={form.formState.errors} />
                  </div>
                </div>
              </FieldSet>
            </TarjetaSeccion>

            <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
              <TarjetaSeccion className="min-w-0">
                <FieldSet>
                  <FieldLegend>Contacto</FieldLegend>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-1">
                    <Controller
                      control={form.control}
                      name="gmail"
                      render={({ field }) => (
                        <Field>
                          <FieldLabel>Correo electrónico *</FieldLabel>
                          <FieldContent>
                            <Input
                              type="email"
                              placeholder="docente@correo.com"
                              {...field}
                              onChange={(e) => {
                                const marcar = casillaTrasCambiarCorreo(field.value, e.target.value, docente?.gmail)
                                if (marcar !== null) form.setValue("restablecerContrasena", marcar)
                                field.onChange(e)
                              }}
                            />
                            <FieldDescription className="text-xs">Obligatorio para notificaciones.</FieldDescription>
                            <FieldError errors={[form.formState.errors.gmail]} />
                          </FieldContent>
                        </Field>
                      )}
                    />
                  </div>
                </FieldSet>
              </TarjetaSeccion>

              <TarjetaSeccion className="min-w-0">
                <FieldSet>
                  <FieldLegend>Acceso</FieldLegend>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {docente && (
                      <Controller
                        control={form.control}
                        name="restablecerContrasena"
                        render={({ field }) => (
                          <CampoRestablecerContrasena checked={field.value} onCheckedChange={field.onChange} />
                        )}
                      />
                    )}
                    {esEdicion && (
                      <Controller
                        control={form.control}
                        name="accesoId"
                        render={({ field }) => (
                          <Field>
                            <FieldLabel>Estado</FieldLabel>
                            <FieldContent>
                              <CampoAcceso value={field.value} onChange={field.onChange} />
                            </FieldContent>
                          </Field>
                        )}
                      />
                    )}
                  </div>
                </FieldSet>
              </TarjetaSeccion>
            </div>

            <TarjetaSeccion destacada>
              <FieldSet>
                <FieldLegend>Datos laborales</FieldLegend>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <Controller
                  control={form.control}
                  name="fechaContratacion"
                  render={({ field }) => (
                    <Field>
                      <FieldLabel>Fecha de contratación</FieldLabel>
                      <FieldContent>
                        <Input type="date" {...field} />
                        <FieldError errors={[form.formState.errors.fechaContratacion]} />
                      </FieldContent>
                    </Field>
                  )}
                />
                <Controller
                  control={form.control}
                  name="tipoContratoId"
                  render={({ field }) => (
                    <Field>
                      <FieldLabel>Tipo de contrato</FieldLabel>
                      <FieldContent>
                        <Select
                          value={field.value ? String(field.value) : "none"}
                          onValueChange={(v) =>
                            field.onChange(v === "none" ? null : Number(v))
                          }
                        >
                          <SelectTrigger className="w-full">
                            <SelectValue>
                              {tiposContrato.find((t) => t.idTipoContrato === field.value)?.nombre ?? "Selecciona..."}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            <SelectGroup>
                              {tiposContrato.map((t) => (
                                <SelectItem key={t.idTipoContrato} value={String(t.idTipoContrato)}>
                                  {t.nombre}
                                </SelectItem>
                              ))}
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                        <FieldError errors={[form.formState.errors.tipoContratoId]} />
                      </FieldContent>
                    </Field>
                  )}
                />
                <Controller
                  control={form.control}
                  name="gradoAcademicoId"
                  render={({ field }) => (
                    <Field>
                      <FieldLabel>Grado académico</FieldLabel>
                      <FieldContent>
                        <Select
                          value={field.value ? String(field.value) : "none"}
                          onValueChange={(v) =>
                            field.onChange(v === "none" ? null : Number(v))
                          }
                        >
                          <SelectTrigger className="w-full">
                            <SelectValue>
                              {gradosAcademicos.find((g) => g.idGradoAcademico === field.value)?.nombre ?? "Selecciona..."}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            <SelectGroup>
                              {gradosAcademicos.map((g) => (
                                <SelectItem key={g.idGradoAcademico} value={String(g.idGradoAcademico)}>
                                  {g.nombre}
                                </SelectItem>
                              ))}
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                        <FieldError errors={[form.formState.errors.gradoAcademicoId]} />
                      </FieldContent>
                    </Field>
                  )}
                />
              </div>
              <Controller
                control={form.control}
                name="niveles"
                render={({ field }) => (
                  <Field>
                    <FieldLabel>Niveles que atiende *</FieldLabel>
                    <FieldDescription className="text-xs">
                      Selecciona al menos un nivel.
                      {nivelesConAsignaciones.length > 0 &&
                        " Los niveles con candado tienen asignaciones en un año vigente o por comenzar: para quitarlos, primero reasígnalas en Cambios de docente."}
                    </FieldDescription>
                    <FieldContent>
                      {!niveles.length ? (
                        <p className="text-sm text-muted-foreground">
                          No hay niveles registrados.
                        </p>
                      ) : (
                        <div className="grid gap-2 sm:grid-cols-3">
                          {niveles.map((nivel) => {
                            const checked = field.value.includes(nivel.idNivel)
                            const bloqueado = checked && nivelesConAsignaciones.includes(nivel.idNivel)
                            return (
                              <CampoChip
                                key={nivel.idNivel}
                                checked={checked}
                                disabled={bloqueado}
                                onCheckedChange={(v) =>
                                  field.onChange(
                                    v
                                      ? [...field.value, nivel.idNivel]
                                      : field.value.filter((id: number) => id !== nivel.idNivel)
                                  )
                                }
                              >
                                <span className="inline-flex items-center gap-1.5">
                                  {nivel.nombre}
                                  {bloqueado && (
                                    <Lock className="size-3.5 text-muted-foreground" aria-label="Tiene asignaciones en este nivel" />
                                  )}
                                </span>
                              </CampoChip>
                            )
                          })}
                        </div>
                      )}
                    </FieldContent>
                    <FieldError errors={[form.formState.errors.niveles]} />
                  </Field>
                )}
              />
            </FieldSet>
            </TarjetaSeccion>
          </FieldGroup>

          <DialogFooter className="shrink-0">
            <DialogTrigger render={<Button variant="outline" />}>Cancelar</DialogTrigger>
            <Button type="submit" disabled={enviando || form.formState.isSubmitting}>
              {enviando && <Loader2 className="animate-spin" data-icon="inline-start" />}
              {esEdicion ? "Guardar cambios" : "Crear docente"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
