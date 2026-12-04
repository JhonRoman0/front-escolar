"use client"

import { Fragment, useMemo, useRef, useState } from "react"
import { toast } from "sonner"
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  CornerDownRight,
  FileCheck,
  FileSpreadsheet,
  Pencil,
  Settings,
  Trash2,
  Plus,
  RotateCcw,
  Upload,
} from "lucide-react"
import { zodResolver } from "@hookform/resolvers/zod"
import { Controller, useForm, useWatch } from "react-hook-form"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { Card, CardContent } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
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
import { BotonReintentar } from "@/components/shared/boton-reintentar"
import { BotonGuardar } from "@/components/shared/boton-guardar"
import { BuscadorTabla } from "@/components/shared/buscador-tabla"
import { FilterSelect } from "@/components/shared/filter-select"
import { HeaderSeccion } from "@/components/shared/header-seccion"
import {
  CampoAcceso,
  FilasCargando,
  MensajeSinDatos,
} from "@/components/shared/table-helpers"
import { guardarConToast } from "@/hooks/guardar-con-toast"
import { useDebouncedValue } from "@/hooks/use-debounce"
import { useEliminarConToast } from "@/hooks/use-eliminar-toast"
import { usePuede } from "@/hooks/use-permisos"
import { useResetAlAbrir } from "@/hooks/use-reset-al-abrir"
import {
  useCambiarEstadoCurso,
  useCambiarSubcursos,
  useCopiarCursos,
  useCursos,
  useEliminarCurso,
  useGuardarSubcurso,
  useImportarCursos,
  useVistaPreviaCursos,
} from "@/hooks/use-academico"
import { useCompetencias } from "@/hooks/use-evaluacion"
import {
  ACCESO,
  ESTADO_ANIO,
  type AnioEscolarResponse,
  type CursoImportResponse,
  type CursoResponse,
  type NivelResponse,
  type CursoVistaPreviaResponse,
} from "@/lib/api/academico"
import { coincideBusqueda, tokensBusqueda } from "@/lib/busqueda"
import { subcursoSchema, type SubcursoValues } from "@/lib/schemas/academico"

import { useFiltrosMalla } from "@/hooks/use-filtros-malla"
import { FiltrosMalla, AvisoMallaBloqueada, TEXTO_ESTADO_ANIO } from "@/components/academico/filtros-malla"

const ESTADO_OPCIONES = [
  { value: String(ACCESO.ACTIVO), label: "Activo" },
  { value: String(ACCESO.INACTIVO), label: "Inactivo" },
]

const COLUMNAS = 7

export function CursosTab() {
  const filtros = useFiltrosMalla()
  const { anio, idAnio, idNivel, nivel } = filtros
  const { data, isLoading, isError, refetch } = useCursos({ idAnio, idNivel })

  const puedeCrear = usePuede("CURSOS", "CREAR")
  const puedeActualizar = usePuede("CURSOS", "ACTUALIZAR")
  const puedeEliminar = usePuede("CURSOS", "ELIMINAR")

  const cambiarEstado = useCambiarEstadoCurso()
  const cambiarSubcursos = useCambiarSubcursos()
  const eliminar = useEliminarCurso()
  const eliminarConToast = useEliminarConToast()

  const [importarOpen, setImportarOpen] = useState(false)
  const [copiarOpen, setCopiarOpen] = useState(false)
  const [expandidos, setExpandidos] = useState<Set<number>>(new Set())
  const [cambiandoId, setCambiandoId] = useState<number | null>(null)
  const [configurandoId, setConfigurandoId] = useState<number | null>(null)
  const [subcursoDialog, setSubcursoDialog] = useState<{ area: CursoResponse; subcurso: CursoResponse | null } | null>(null)

  const [busqueda, setBusqueda] = useState("")
  const [filtroEstado, setFiltroEstado] = useState("")
  const busquedaDebounced = useDebouncedValue(busqueda, 400)

  const cursos = useMemo(() => data ?? [], [data])
  const principales = useMemo(() => cursos.filter((c) => c.tipo !== "SUBCURSO"), [cursos])
  const subcursosPorArea = useMemo(() => {
    const mapa = new Map<number, CursoResponse[]>()
    for (const c of cursos) {
      if (c.tipo !== "SUBCURSO" || c.idCursoPadre == null) continue
      mapa.set(c.idCursoPadre, [...(mapa.get(c.idCursoPadre) ?? []), c])
    }
    return mapa
  }, [cursos])

  const configurable = anio?.estado === ESTADO_ANIO.POR_COMENZAR
  const configurando = cursos.find((c) => c.idCurso === configurandoId) ?? null
  const areaDialog = cursos.find((c) => c.idCurso === subcursoDialog?.area.idCurso) ?? null
  const subcursoActual = cursos.find((c) => c.idCurso === subcursoDialog?.subcurso?.idCurso) ?? null

  function cerrarDialogos() {
    setConfigurandoId(null)
    setSubcursoDialog(null)
    setImportarOpen(false)
    setCopiarOpen(false)
  }

  function validarOperacion(curso: CursoResponse, permitido: boolean) {
    if (!configurable || !permitido || curso.idAnio !== idAnio || curso.idNivel !== idNivel) {
      throw new Error("No puedes modificar este curso en el contexto actual")
    }
  }

  async function eliminarCurso(id: number) {
    const curso = cursos.find((c) => c.idCurso === id)
    if (!curso) throw new Error("El curso ya no está disponible")
    validarOperacion(curso, puedeEliminar)
    await eliminar.mutateAsync(id)
  }

  async function sincronizarCurso(id: number) {
    const resultado = await refetch({ throwOnError: true })
    const actualizado = resultado.data?.find((c) => c.idCurso === id)
    if (!actualizado) throw new Error("El curso ya no está disponible")
    return actualizado
  }
  // Un vigente sin cursos en el nivel admite una importación inicial (igual que el backend).
  const vigenteVacio = anio?.estado === ESTADO_ANIO.VIGENTE && !isLoading && principales.length === 0
  const origenesCopia = filtros.anios.filter(
    (a) => a.estado === ESTADO_ANIO.VIGENTE || a.estado === ESTADO_ANIO.CERRADO
  )
  const puedeImportar = puedeCrear && !!anio && (configurable || vigenteVacio)
  const puedeCopiar =
    puedeCrear && configurable && !isLoading && principales.length === 0 && origenesCopia.length > 0

  const filtrados = useMemo(() => {
    const tokens = tokensBusqueda(busquedaDebounced)
    return principales.filter((curso) => {
      if (filtroEstado && String(curso.accesoId) !== filtroEstado) return false
      const subcursos = subcursosPorArea.get(curso.idCurso) ?? []
      return coincideBusqueda(
        [curso.codigo, curso.nombre, ...subcursos.map((s) => s.nombre)],
        tokens
      )
    })
  }, [principales, subcursosPorArea, busquedaDebounced, filtroEstado])

  const hayFiltros = busqueda.trim() !== "" || filtroEstado !== ""

  function alternarExpandido(idCurso: number, abierto?: boolean) {
    setExpandidos((prev) => {
      const siguiente = new Set(prev)
      if (abierto ?? !siguiente.has(idCurso)) siguiente.add(idCurso)
      else siguiente.delete(idCurso)
      return siguiente
    })
  }

  async function handleCambiarEstado(curso: CursoResponse, activar: boolean) {
    try {
      validarOperacion(curso, puedeActualizar)
      setCambiandoId(curso.idCurso)
      await cambiarEstado.mutateAsync({
        id: curso.idCurso,
        accesoId: activar ? ACCESO.ACTIVO : ACCESO.INACTIVO,
      })
    } finally {
      setCambiandoId(null)
    }
  }

  async function aplicarSubcursos(area: CursoResponse, tieneSubcursos: boolean) {
    try {
      validarOperacion(area, puedeActualizar)
      setCambiandoId(area.idCurso)
      await cambiarSubcursos.mutateAsync({ id: area.idCurso, tieneSubcursos })
      alternarExpandido(area.idCurso, tieneSubcursos)
    } finally {
      setCambiandoId(null)
    }
  }

  return (
    <Card>
      <CardContent className="flex flex-col gap-4 p-4">
        <HeaderSeccion
          titulo="Cursos"
          descripcion="Malla curricular por año escolar y nivel, importada del registro de notas del SIAGIE."
          acciones={
            <div className="flex flex-wrap items-center gap-2">
              {puedeCopiar && (
                <Button variant="outline" onClick={() => setCopiarOpen(true)}>
                  <Copy data-icon="inline-start" />
                  Copiar de otro año
                </Button>
              )}
              {puedeImportar && (
                <Button variant="brand" onClick={() => setImportarOpen(true)}>
                  <FileSpreadsheet data-icon="inline-start" />
                  Importar Excel
                </Button>
              )}
            </div>
          }
        />

        {anio && !configurable && (
          <AvisoMallaBloqueada
            anio={anio}
            extra={vigenteVacio && puedeCrear ? "Como este nivel aún no tiene cursos, puedes hacer una importación inicial." : undefined}
          />
        )}

        <div className="flex flex-wrap items-center gap-2">
          <BuscadorTabla
            value={busqueda}
            onValueChange={setBusqueda}
            placeholder="Buscar por código o nombre..."
            className="min-w-[200px] max-w-[320px] flex-1"
          />
          <FiltrosMalla
            anios={filtros.anios}
            niveles={filtros.niveles}
            idAnio={idAnio}
            idNivel={idNivel}
            onAnio={(id) => { cerrarDialogos(); filtros.setIdAnio(id) }}
            onNivel={(id) => { cerrarDialogos(); filtros.setIdNivel(id) }}
          />
          <FilterSelect
            value={filtroEstado}
            onValueChange={setFiltroEstado}
            options={ESTADO_OPCIONES}
            allLabel="Todos los estados"
            className="w-[170px]"
          />
          {hayFiltros && (
            <Button
              variant="outline"
              size="sm"
              className="ml-auto text-muted-foreground"
              onClick={() => {
                setBusqueda("")
                setFiltroEstado("")
              }}
            >
              <RotateCcw className="mr-1 size-3.5" />
              Limpiar filtros
            </Button>
          )}
        </div>

        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader appearance="soft-gray">
              <TableRow>
                <TableHead className="w-[190px] text-center">Código</TableHead>
                <TableHead>Curso</TableHead>
                <TableHead className="w-[110px] text-center">Tipo</TableHead>
                <TableHead className="w-[120px] text-center">Competencias</TableHead>
                <TableHead className="w-[110px] text-center">Subcursos</TableHead>
                <TableHead className="w-[170px] text-center">Estado</TableHead>
                <TableHead className="w-[90px] text-center">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <FilasCargando columnas={COLUMNAS} />
              ) : isError ? (
                <MensajeSinDatos columnas={COLUMNAS} mensaje="No se pudo cargar. Recarga la pantalla." />
              ) : !filtrados.length ? (
                <MensajeSinDatos
                  columnas={COLUMNAS}
                  mensaje={
                    hayFiltros
                      ? "Sin resultados para los filtros seleccionados."
                      : `El año ${anio?.anio ?? ""} aún no tiene cursos en ${nivel?.nombre ?? "este nivel"}.${
                          puedeImportar ? " Importa el Excel del SIAGIE para cargarlos." : ""
                        }`
                  }
                />
              ) : (
                filtrados.map((curso) => {
                  const esArea = curso.tipo === "AREA"
                  const expandido = curso.tieneSubcursos && expandidos.has(curso.idCurso)
                  return (
                    <Fragment key={curso.idCurso}>
                      <TableRow>
                        <TableCell className="text-center">
                          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1.5">
                            {curso.tieneSubcursos ? (
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                className="justify-self-end"
                                aria-label={`${expandido ? "Ocultar" : "Ver"} subcursos de ${curso.nombre}`}
                                onClick={() => alternarExpandido(curso.idCurso)}
                              >
                                {expandido ? <ChevronDown /> : <ChevronRight />}
                              </Button>
                            ) : (
                              <span />
                            )}
                            <Badge variant="outline" className="font-mono text-[11px] font-semibold text-muted-foreground">
                              {curso.codigo}
                            </Badge>
                            <span aria-hidden="true" />
                          </div>
                        </TableCell>
                        <TableCell className="font-medium whitespace-normal break-words">{curso.nombre}</TableCell>
                        <TableCell className="text-center">
                          {esArea ? <Badge variant="secondary">Área</Badge> : <Badge variant="info">Transversal</Badge>}
                        </TableCell>
                        <TableCell className="text-center tabular-nums">{curso.cantidadCompetencias}</TableCell>
                        <TableCell className="text-center tabular-nums">
                          {esArea ? (
                            subcursosPorArea.get(curso.idCurso)?.length ?? 0
                          ) : (
                            <span className="text-xs text-muted-foreground">No aplica</span>
                          )}
                        </TableCell>
                        <TableCell className="text-center">
                          <EstadoBadge accesoId={curso.accesoId} />
                        </TableCell>
                        <TableCell className="text-center">
                          <div className="flex justify-center gap-2">
                            {puedeActualizar && configurable && (
                              <Tooltip>
                                <TooltipTrigger
                                  render={
                                    <Button
                                      variant="outline"
                                      size="icon-sm"
                                      disabled={!esArea}
                                      focusableWhenDisabled
                                      className="disabled:pointer-events-auto"
                                      aria-label={`Configurar subcursos de ${curso.nombre}`}
                                      onClick={() => setConfigurandoId(curso.idCurso)}
                                    />
                                  }
                                >
                                  <Settings />
                                </TooltipTrigger>
                                <TooltipContent>
                                  {esArea ? "Configurar subcursos" : "No aplica a transversales"}
                                </TooltipContent>
                              </Tooltip>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                      {expandido && (
                        <FilasSubcursos
                          area={curso}
                          subcursos={subcursosPorArea.get(curso.idCurso) ?? []}
                          configurable={configurable}
                          puedeCrear={puedeCrear}
                          puedeActualizar={puedeActualizar}
                          puedeEliminar={puedeEliminar}
                          onEliminar={(subcurso) =>
                            eliminarConToast(eliminarCurso, {
                              id: subcurso.idCurso,
                              mensaje: `Subcurso "${subcurso.nombre}" eliminado`,
                            })
                          }
                          onAbrir={(subcurso) => setSubcursoDialog({ area: curso, subcurso })}
                        />
                      )}
                    </Fragment>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>

        {isError && <BotonReintentar refetch={refetch} />}

        {configurando && configurando.tipo === "AREA" && configurable && puedeActualizar && (
          <ConfiguracionCursoDialog
            key={configurando.idCurso}
            curso={configurando}
            cantidadSubcursos={subcursosPorArea.get(configurando.idCurso)?.length ?? 0}
            ocupado={cambiandoId !== null}
            onCerrar={() => setConfigurandoId(null)}
            onSubcursos={(curso, habilitados) => aplicarSubcursos(curso, habilitados)}
            onSincronizar={() => sincronizarCurso(configurando.idCurso)}
          />
        )}

        {subcursoDialog && areaDialog && configurable &&
          (subcursoDialog.subcurso ? puedeActualizar && subcursoActual : puedeCrear) && (
          <SubcursoDialog
            key={subcursoActual?.idCurso ?? `nuevo-${areaDialog.idCurso}`}
            open
            onOpenChange={(abierto) => !abierto && setSubcursoDialog(null)}
            area={areaDialog}
            subcurso={subcursoActual}
            ocupado={cambiandoId !== null}
            onEstado={(curso, activar) => handleCambiarEstado(curso, activar)}
            onSincronizar={() => sincronizarCurso(subcursoActual?.idCurso ?? areaDialog.idCurso)}
            validarGuardar={() => validarOperacion(areaDialog, subcursoDialog.subcurso ? puedeActualizar : puedeCrear)}
          />
        )}

        {anio && (
          <ImportarCursosModal
            open={importarOpen}
            onOpenChange={setImportarOpen}
            anio={anio}
            onImportado={(idNivelImportado) => filtros.setIdNivel(idNivelImportado)}
          />
        )}

        {anio && nivel && (
          <CopiarCursosModal
            open={copiarOpen}
            onOpenChange={setCopiarOpen}
            destino={anio}
            nivel={nivel}
            origenes={origenesCopia}
          />
        )}
      </CardContent>
    </Card>
  )
}

// ── Subcursos de un área ─────────────────────────────────────────────────

function FilasSubcursos({
  area,
  subcursos,
  configurable,
  puedeCrear,
  puedeActualizar,
  puedeEliminar,
  onEliminar,
  onAbrir,
}: {
  area: CursoResponse
  subcursos: CursoResponse[]
  configurable: boolean
  puedeCrear: boolean
  puedeActualizar: boolean
  puedeEliminar: boolean
  onEliminar: (subcurso: CursoResponse) => Promise<void>
  /** Sin subcurso abre el diálogo para crear uno. */
  onAbrir: (subcurso: CursoResponse | null) => void
}) {
  const [subcursoPorEliminar, setSubcursoPorEliminar] = useState<number | null>(null)
  const { data: competencias = [] } = useCompetencias(area.idCurso)
  const codigoPorId = new Map(competencias.map((c) => [c.idCompetencia, c.codigo]))

  // Competencias activas del área que ningún subcurso activo evalúa.
  const cubiertas = new Set(
    subcursos.filter((s) => s.accesoId === ACCESO.ACTIVO).flatMap((s) => s.idCompetencias)
  )
  const sinCubrir = competencias.filter(
    (c) => c.accesoId === ACCESO.ACTIVO && !cubiertas.has(c.idCompetencia)
  )

  return (
    <>
      {subcursos.map((subcurso) => (
        <TableRow key={subcurso.idCurso} className="bg-muted/30">
          <TableCell>
            <CornerDownRight className="mx-auto size-4 text-muted-foreground" />
          </TableCell>
          <TableCell className="font-medium whitespace-normal break-words">{subcurso.nombre}</TableCell>
          <TableCell className="text-center">
            <Badge variant="outline">Subcurso</Badge>
          </TableCell>
          <TableCell>
            <div className="flex flex-wrap justify-center gap-1">
              {subcurso.idCompetencias.map((id) => (
                <Badge key={id} variant="outline" className="font-mono text-[11px]">
                  {codigoPorId.get(id) ?? "…"}
                </Badge>
              ))}
            </div>
          </TableCell>
          <TableCell />
          <TableCell className="text-center">
            <EstadoBadge accesoId={subcurso.accesoId} />
          </TableCell>
          <TableCell className="text-center">
            <div className="flex justify-center gap-2">
              {puedeActualizar && configurable && (
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <Button
                        variant="outline"
                        size="icon-sm"
                        aria-label={`Editar ${subcurso.nombre}`}
                        onClick={() => onAbrir(subcurso)}
                      />
                    }
                  >
                    <Pencil />
                  </TooltipTrigger>
                  <TooltipContent>Editar curso</TooltipContent>
                </Tooltip>
              )}
              {puedeEliminar && configurable && (
                <>
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <Button
                          variant="outline"
                          size="icon-sm"
                          aria-label={`Eliminar subcurso ${subcurso.nombre}`}
                          aria-haspopup="dialog"
                          onClick={() => setSubcursoPorEliminar(subcurso.idCurso)}
                        />
                      }
                    >
                      <Trash2 className="text-destructive" />
                    </TooltipTrigger>
                    <TooltipContent>Eliminar curso</TooltipContent>
                  </Tooltip>
                  <ConfirmarEliminar
                    open={subcursoPorEliminar === subcurso.idCurso}
                    onOpenChange={(open) => {
                      if (!open) setSubcursoPorEliminar(null)
                    }}
                    titulo={`Eliminar ${subcurso.nombre}`}
                    descripcion={`Se eliminará el subcurso "${subcurso.nombre}" de ${area.nombre}.`}
                    onConfirm={() => onEliminar(subcurso)}
                  />
                </>
              )}
            </div>
          </TableCell>
        </TableRow>
      ))}
      <TableRow className="bg-muted/30 hover:bg-muted/30">
        <TableCell colSpan={COLUMNAS}>
          <div className="flex flex-wrap items-center gap-3 pl-9">
            {configurable && puedeCrear && (
              <Button variant="outline" size="sm" onClick={() => onAbrir(null)}>
                <Plus data-icon="inline-start" />
                Agregar subcurso
              </Button>
            )}
            {subcursos.length === 0 ? (
              <span className="text-xs text-muted-foreground">
                {area.nombre} aún no tiene subcursos.
              </span>
            ) : (
              sinCubrir.length > 0 && (
                <span className="flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-400">
                  <AlertTriangle className="size-3.5" />
                  Ningún subcurso evalúa: {sinCubrir.map((c) => `${c.codigo} ${c.competencia}`).join(" · ")}
                </span>
              )
            )}
          </div>
        </TableCell>
      </TableRow>
    </>
  )
}

/** Los endpoints son independientes: conserva éxitos parciales y refresca la base para reintentar. */
function useGuardadoCurso(curso: CursoResponse, onSincronizar: () => Promise<CursoResponse>) {
  const [original, setOriginal] = useState(curso)
  const [enviando, setEnviando] = useState(false)
  const [errorSincronizacion, setErrorSincronizacion] = useState(false)
  const [resultado, setResultado] = useState("")
  const bloqueo = useRef(false)

  async function sincronizar() {
    try {
      setOriginal(await onSincronizar())
      setErrorSincronizacion(false)
      return true
    } catch {
      setErrorSincronizacion(true)
      return false
    }
  }

  async function ejecutar(operaciones: { nombre: string; guardar: () => Promise<unknown>; exito: string }[], ocupado: boolean) {
    if (bloqueo.current || ocupado || errorSincronizacion || !operaciones.length) return false
    bloqueo.current = true
    setEnviando(true)
    setResultado("")
    const completadas: string[] = []
    let operacion = "los cambios"
    let errorGuardado: unknown
    try {
      for (const pendiente of operaciones) {
        operacion = pendiente.nombre
        await pendiente.guardar()
        completadas.push(pendiente.exito)
      }
    } catch (error) {
      errorGuardado = error
    }
    try {
      const sincronizado = await sincronizar()
      const mensaje = errorGuardado
        ? `${completadas.length ? `Guardado parcial. ${completadas.join(" ")} ` : ""}No se pudo guardar ${operacion}: ${errorGuardado instanceof Error ? errorGuardado.message : "Error al guardar"}.`
        : "Cambios guardados correctamente."
      const detalle = sincronizado ? mensaje : `${mensaje} No se pudieron sincronizar los datos. Reintenta la sincronización antes de guardar de nuevo.`
      setResultado(detalle)
      if (errorGuardado || !sincronizado) toast.error(detalle)
      else toast.success(detalle)
      return !errorGuardado && sincronizado
    } finally {
      bloqueo.current = false
      setEnviando(false)
    }
  }

  async function reintentarSincronizacion(ocupado: boolean) {
    if (bloqueo.current || ocupado) return
    bloqueo.current = true
    setEnviando(true)
    try {
      if (await sincronizar()) {
        setResultado("Datos sincronizados. Revisa los cambios pendientes antes de guardar.")
      } else {
        toast.error("No se pudieron sincronizar los datos. Vuelve a intentarlo.")
      }
    } finally {
      bloqueo.current = false
      setEnviando(false)
    }
  }

  return { original, enviando, errorSincronizacion, resultado, bloqueo, ejecutar, reintentarSincronizacion }
}

function ConfiguracionCursoDialog({
  curso,
  cantidadSubcursos,
  ocupado,
  onCerrar,
  onSubcursos,
  onSincronizar,
}: {
  curso: CursoResponse
  cantidadSubcursos: number
  ocupado: boolean
  onCerrar: () => void
  onSubcursos: (curso: CursoResponse, habilitados: boolean) => Promise<void>
  onSincronizar: () => Promise<CursoResponse>
}) {
  const [habilitados, setHabilitados] = useState(curso.tieneSubcursos)
  const [confirmando, setConfirmando] = useState(false)
  const { original, enviando, errorSincronizacion, resultado, bloqueo, ejecutar, reintentarSincronizacion } = useGuardadoCurso(curso, onSincronizar)
  const cambioSubcursos = curso.tipo === "AREA" && habilitados !== original.tieneSubcursos
  const hayCambios = cambioSubcursos

  async function guardar(confirmado = false) {
    if (bloqueo.current || ocupado || errorSincronizacion || !hayCambios || (confirmando && !confirmado)) return
    if (!confirmado && cambioSubcursos && !habilitados && cantidadSubcursos > 0) {
      setConfirmando(true)
      return
    }
    setConfirmando(false)
    const exito = await ejecutar([
      ...(cambioSubcursos ? [{
        nombre: "la configuración de subcursos",
        guardar: () => onSubcursos(curso, habilitados),
        exito: !habilitados && cantidadSubcursos > 0
          ? "Se deshabilitaron los subcursos y se eliminaron sus hijos."
          : `Se ${habilitados ? "habilitaron" : "deshabilitaron"} los subcursos.`,
      }] : []),
    ], ocupado)
    if (exito) onCerrar()
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !bloqueo.current && !ocupado && !confirmando && onCerrar()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Configurar subcursos</DialogTitle>
          <DialogDescription>
            {curso.codigo} · {curso.nombre}. Los datos del curso se actualizan mediante la importación.
          </DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); void guardar() }}>
          <fieldset disabled={ocupado || enviando || confirmando || errorSincronizacion} className="space-y-4">
            {curso.tipo === "AREA" && (
              <div className="space-y-3 border-t pt-4">
                <Field>
                  <FieldLabel>Configuración de subcursos</FieldLabel>
                  <FieldContent>
                    <Select value={String(habilitados)} onValueChange={(value) => value !== null && setHabilitados(value === "true")}>
                      <SelectTrigger className="w-full">
                        <SelectValue>{habilitados ? "Habilitados" : "Deshabilitados"}</SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectItem value="true">Habilitados</SelectItem>
                          <SelectItem value="false">Deshabilitados</SelectItem>
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                    <FieldDescription>
                      Habilitarlos permite agregar subcursos
                    </FieldDescription>
                  </FieldContent>
                </Field>
              </div>
            )}
          </fieldset>
          {resultado && <p role="status" className="text-sm text-muted-foreground">{resultado}</p>}
          {errorSincronizacion && (
            <fieldset disabled={ocupado || enviando}>
              <BotonReintentar refetch={() => void reintentarSincronizacion(ocupado)} />
            </fieldset>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={ocupado || enviando || confirmando} onClick={onCerrar}>Cerrar</Button>
            <BotonGuardar etiqueta="Guardar" enviando={enviando} disabled={ocupado || confirmando || errorSincronizacion || !hayCambios} />
          </DialogFooter>
        </form>
        <ConfirmarEliminar
          open={confirmando}
          onOpenChange={setConfirmando}
          disabled={ocupado || enviando}
          titulo={`Quitar los subcursos de ${curso.nombre}`}
          descripcion={`Se eliminarán sus ${cantidadSubcursos} subcursos y "${curso.nombre}" volverá a dictarse como un solo curso.`}
          textoBoton="Confirmar y guardar"
          onConfirm={() => guardar(true)}
        />
      </DialogContent>
    </Dialog>
  )
}

function SubcursoDialog({
  open,
  onOpenChange,
  area,
  subcurso,
  ocupado,
  onEstado,
  validarGuardar,
  onSincronizar,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  area: CursoResponse
  subcurso: CursoResponse | null
  ocupado: boolean
  onEstado: (curso: CursoResponse, activar: boolean) => Promise<void>
  validarGuardar: () => void
  onSincronizar: () => Promise<CursoResponse>
}) {
  const guardar = useGuardarSubcurso()
  const { original, enviando, errorSincronizacion, resultado, bloqueo, ejecutar, reintentarSincronizacion } = useGuardadoCurso(subcurso ?? area, onSincronizar)
  const [accesoId, setAccesoId] = useState(subcurso?.accesoId ?? ACCESO.ACTIVO)
  const { data: competencias = [], isLoading } = useCompetencias(area.idCurso)
  const nombre = subcurso?.nombre ?? ""
  const idCompetencias = useMemo(() => subcurso?.idCompetencias ?? [], [subcurso])

  const form = useForm<SubcursoValues>({
    resolver: zodResolver(subcursoSchema),
    defaultValues: { nombre, idCompetencias },
  })
  // El diálogo se monta por id. Un refetch tras guardar solo el estado no debe
  // borrar los cambios pendientes de nombre o competencias.
  useResetAlAbrir(open, form, { nombre, idCompetencias }, [subcurso?.idCurso, area.idCurso])
  const nombreActual = useWatch({ control: form.control, name: "nombre" })
  const competenciasActuales = useWatch({ control: form.control, name: "idCompetencias" })
  const cambioAcademico = !subcurso || nombreActual.trim() !== original.nombre.trim() ||
    competenciasActuales.length !== original.idCompetencias.length ||
    competenciasActuales.some((id) => !original.idCompetencias.includes(id))
  const cambioEstado = !!subcurso && accesoId !== original.accesoId
  const hayCambios = cambioAcademico || cambioEstado

  // Las inactivas solo aparecen si el subcurso ya las tenía, para poder quitarlas.
  const opciones = competencias.filter(
    (c) => c.accesoId === ACCESO.ACTIVO || idCompetencias.includes(c.idCompetencia)
  )

  async function onSubmit(values: SubcursoValues) {
    if (ocupado || guardar.isPending || bloqueo.current || errorSincronizacion || !hayCambios) return
    const guardarAcademico = async () => {
      validarGuardar()
      return guardar.mutateAsync({
        idArea: area.idCurso,
        idSubcurso: subcurso?.idCurso,
        data: { nombre: values.nombre, idCompetencias: values.idCompetencias },
      })
    }
    if (!subcurso) {
      await guardarConToast(async () => {
        await guardarAcademico()
        toast.success("Subcurso creado")
        onOpenChange(false)
      })
      return
    }
    const exito = await ejecutar([
      ...(cambioAcademico ? [{ nombre: "los datos académicos", guardar: guardarAcademico, exito: "Se guardaron el nombre y las competencias." }] : []),
      ...(cambioEstado ? [{
        nombre: "el estado del subcurso",
        guardar: () => { validarGuardar(); return onEstado(subcurso, accesoId === ACCESO.ACTIVO) },
        exito: `Se guardó el estado ${accesoId === ACCESO.ACTIVO ? "Activo" : "Inactivo"}.`,
      }] : []),
    ], ocupado)
    if (exito) onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={(abierto) => !bloqueo.current && !ocupado && !form.formState.isSubmitting && onOpenChange(abierto)}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold tracking-tight">
            {subcurso ? "Editar subcurso" : `Nuevo subcurso de ${area.nombre}`}
          </DialogTitle>
          <DialogDescription>
            Elige qué competencias de {area.nombre} evalúa este subcurso.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <fieldset disabled={ocupado || enviando || form.formState.isSubmitting || errorSincronizacion} className="space-y-4">
          <FieldGroup>
            <Controller
              control={form.control}
              name="nombre"
              render={({ field }) => (
                <Field>
                  <FieldLabel>Nombre del subcurso</FieldLabel>
                  <FieldContent>
                    <Input placeholder="Ej: Álgebra" autoFocus {...field} />
                    <FieldError errors={[form.formState.errors.nombre]} />
                  </FieldContent>
                </Field>
              )}
            />
            <Controller
              control={form.control}
              name="idCompetencias"
              render={({ field }) => (
                <Field>
                  <FieldLabel>Competencias que evalúa</FieldLabel>
                  <FieldContent>
                    {isLoading ? (
                      <p className="text-sm text-muted-foreground">Cargando competencias...</p>
                    ) : (
                      <div className="flex flex-col gap-2 rounded-lg border p-3">
                        {opciones.map((c) => {
                          const marcada = field.value.includes(c.idCompetencia)
                          return (
                            <label key={c.idCompetencia} className="flex cursor-pointer items-start gap-2.5 text-sm">
                              <Checkbox
                                className="mt-0.5"
                                checked={marcada}
                                onCheckedChange={(checked) =>
                                  field.onChange(
                                    checked
                                      ? [...field.value, c.idCompetencia]
                                      : field.value.filter((id) => id !== c.idCompetencia)
                                  )
                                }
                              />
                              <span>
                                <span className="font-mono text-xs text-muted-foreground">{c.codigo}</span>{" "}
                                {c.competencia}
                                {c.accesoId !== ACCESO.ACTIVO && (
                                  <span className="text-xs text-muted-foreground"> (inactiva)</span>
                                )}
                              </span>
                            </label>
                          )
                        })}
                      </div>
                    )}
                    <FieldDescription className="text-xs">
                      Varios subcursos pueden evaluar la misma competencia.
                    </FieldDescription>
                    <FieldError errors={[form.formState.errors.idCompetencias]} />
                  </FieldContent>
                </Field>
              )}
            />
            {subcurso && (
              <Field>
                <FieldLabel>Estado del subcurso</FieldLabel>
                <FieldContent>
                  <CampoAcceso value={accesoId} onChange={setAccesoId} />
                </FieldContent>
              </Field>
            )}
          </FieldGroup>
          </fieldset>
          {resultado && <p role="status" className="text-sm text-muted-foreground">{resultado}</p>}
          {errorSincronizacion && (
            <fieldset disabled={ocupado || enviando || form.formState.isSubmitting}>
              <BotonReintentar refetch={() => void reintentarSincronizacion(ocupado)} />
            </fieldset>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={ocupado || enviando || form.formState.isSubmitting} onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <BotonGuardar
              etiqueta={subcurso ? "Guardar cambios" : "Crear subcurso"}
              enviando={enviando || form.formState.isSubmitting}
              disabled={ocupado || errorSincronizacion || !hayCambios}
            />
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

// ── Importar Excel ───────────────────────────────────────────────────────

function ImportarCursosModal({
  open,
  onOpenChange,
  anio,
  onImportado,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  anio: AnioEscolarResponse
  /** El nivel lo decide el archivo: la pantalla se mueve a ese nivel al terminar. */
  onImportado: (idNivel: number) => void
}) {
  const vistaPrevia = useVistaPreviaCursos()
  const importar = useImportarCursos()
  const [archivo, setArchivo] = useState<File | null>(null)
  const [vista, setVista] = useState<CursoVistaPreviaResponse | null>(null)
  const [resultado, setResultado] = useState<CursoImportResponse | null>(null)

  function limpiar() {
    setArchivo(null)
    setVista(null)
    setResultado(null)
  }

  function handleOpenChange(abierto: boolean) {
    if (!abierto) limpiar()
    onOpenChange(abierto)
  }

  async function handleArchivo(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (!file) return
    if (!file.name.toLowerCase().endsWith(".xlsx")) {
      toast.error("El archivo debe ser un documento Excel (.xlsx)")
      return
    }
    setArchivo(file)
    setVista(null)
    try {
      setVista(await vistaPrevia.mutateAsync({ archivo: file, idAnio: anio.idAnio }))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo leer el archivo")
    }
  }

  async function handleImportar() {
    if (!archivo || !vista) return
    try {
      const res = await importar.mutateAsync({ archivo, idAnio: anio.idAnio })
      setResultado(res)
      onImportado(vista.idNivel)
      toast.success(`Cursos de ${vista.nivel} importados al año ${anio.anio}`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Error al importar los cursos")
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="flex max-h-[90dvh] flex-col overflow-hidden sm:max-w-2xl">
        <DialogHeader className="shrink-0">
          <DialogTitle className="flex items-center gap-2 text-lg font-semibold tracking-tight">
            <FileSpreadsheet className="size-5 text-primary" />
            Importar cursos del SIAGIE al año {anio.anio}
          </DialogTitle>
          <DialogDescription>
            Sube el registro de notas (.xlsx) que descargas del SIAGIE. Se cargan las áreas y sus
            competencias del nivel que indica el archivo.
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto py-2">
          {resultado ? (
            <>
              <div className="flex items-center gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-emerald-950 dark:text-emerald-200">
                <CheckCircle2 className="size-6 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <p className="font-semibold leading-tight">Importación completada</p>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <Contador valor={resultado.creados} texto="Nuevos" />
                <Contador valor={resultado.actualizados} texto="Actualizados" />
              </div>
            </>
          ) : (
            <>
              <label
                htmlFor="excel-cursos"
                className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-muted-foreground/25 p-5 text-center transition-colors hover:bg-muted/40"
              >
                <Upload className="mb-2 size-7 text-muted-foreground" />
                <span className="text-sm font-semibold text-primary">
                  {archivo ? "Elegir otro archivo" : "Seleccionar archivo .xlsx"}
                </span>
                {archivo && (
                  <span className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                    <FileCheck className="size-3.5 text-emerald-600" />
                    {archivo.name}
                  </span>
                )}
                <input
                  id="excel-cursos"
                  type="file"
                  accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  className="hidden"
                  onChange={handleArchivo}
                />
              </label>

              {vistaPrevia.isPending && <p className="text-center text-sm text-muted-foreground">Leyendo el archivo...</p>}

              {vista && <VistaPrevia vista={vista} />}
            </>
          )}
        </div>

        {resultado ? (
          <DialogFooter className="shrink-0">
            <Button variant="brand" className="w-full" onClick={() => handleOpenChange(false)}>
              Entendido
            </Button>
          </DialogFooter>
        ) : (
          <DialogFooter className="shrink-0">
            <Button type="button" variant="outline" onClick={() => handleOpenChange(false)} disabled={importar.isPending}>
              Cancelar
            </Button>
            <Button variant="brand" onClick={handleImportar} disabled={!vista || importar.isPending}>
              {importar.isPending ? "Importando..." : `Importar ${vista?.areas.length ?? ""} cursos`}
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  )
}

function Contador({ valor, texto }: { valor: number; texto: string }) {
  return (
    <div className="rounded-xl border bg-muted/40 p-3 text-center">
      <span className="text-xl font-bold text-foreground">{valor}</span>
      <p className="mt-0.5 text-[11px] text-muted-foreground">{texto}</p>
    </div>
  )
}

function VistaPrevia({ vista }: { vista: CursoVistaPreviaResponse }) {
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2 text-sm">
        <Dato titulo="Nivel" valor={vista.nivelArchivo} />
        <Dato titulo="Año del archivo" valor={vista.anioArchivo ?? "—"} />
        <Dato titulo="Periodo" valor={vista.periodoArchivo ?? "—"} />
      </div>

      {(vista.advertencias.length > 0 || vista.seInactivan.length > 0) && (
        <div className="space-y-1 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-700/50 dark:bg-amber-500/10 dark:text-amber-300">
          {vista.advertencias.map((a) => (
            <p key={a} className="flex gap-2">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              {a}
            </p>
          ))}
          {vista.seInactivan.length > 0 && (
            <p className="flex gap-2">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              Ya no vienen en el archivo y se inactivarán: {vista.seInactivan.join(", ")}.
            </p>
          )}
        </div>
      )}

      <div className="rounded-lg border">
        {vista.areas.map((area) => (
          <div key={area.codigo} className="border-b px-3 py-2.5 last:border-b-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="font-mono text-[11px]">{area.codigo}</Badge>
              <span className="text-sm font-medium">{area.nombre}</span>
              {area.tipo === "TRANSVERSAL" && <Badge variant="info">Transversal</Badge>}
              <Badge variant={area.accion === "NUEVA" ? "success" : "secondary"} className="ml-auto">
                {area.accion === "NUEVA" ? "Nueva" : "Se actualiza"}
              </Badge>
            </div>
            <ul className="mt-1.5 space-y-0.5 pl-1 text-xs text-muted-foreground">
              {area.competencias.map((c) => (
                <li key={c.codigo}>
                  <span className="font-mono">{c.codigo}</span> {c.nombre}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  )
}

function Dato({ titulo, valor }: { titulo: string; valor: string }) {
  return (
    <div className="rounded-lg border bg-muted/30 px-3 py-2">
      <p className="text-[11px] text-muted-foreground">{titulo}</p>
      <p className="truncate font-medium">{valor}</p>
    </div>
  )
}

// ── Copiar de otro año ───────────────────────────────────────────────────

function CopiarCursosModal({
  open,
  onOpenChange,
  destino,
  nivel,
  origenes,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  destino: AnioEscolarResponse
  nivel: NivelResponse
  origenes: AnioEscolarResponse[]
}) {
  const copiar = useCopiarCursos()
  const ordenados = [...origenes].sort((a, b) => b.anio.localeCompare(a.anio))
  const [idOrigen, setIdOrigen] = useState<string>("")
  const origen = idOrigen || (ordenados[0] ? String(ordenados[0].idAnio) : "")

  async function handleCopiar() {
    try {
      const copiados = await copiar.mutateAsync({
        idAnioOrigen: Number(origen),
        idAnioDestino: destino.idAnio,
        idNivel: nivel.idNivel,
      })
      const anioOrigen = ordenados.find((a) => String(a.idAnio) === origen)?.anio
      toast.success(`Se copiaron ${copiados.length} cursos de ${nivel.nombre} del ${anioOrigen}`)
      onOpenChange(false)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Error al copiar los cursos")
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold tracking-tight">
            Copiar cursos al año {destino.anio}
          </DialogTitle>
          <DialogDescription>
            Se copian las áreas, competencias y subcursos de {nivel.nombre} del año que elijas.
          </DialogDescription>
        </DialogHeader>
        <Field>
          <FieldLabel>Copiar desde</FieldLabel>
          <FieldContent>
            <FilterSelect
              value={origen}
              onValueChange={setIdOrigen}
              options={ordenados.map((a) => ({
                value: String(a.idAnio),
                label: `${a.anio} (${TEXTO_ESTADO_ANIO[a.estado]})`,
              }))}
              includeAll={false}
              allLabel="Selecciona"
              className="w-full"
            />
          </FieldContent>
        </Field>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={copiar.isPending}>
            Cancelar
          </Button>
          <Button variant="brand" onClick={handleCopiar} disabled={!origen || copiar.isPending}>
            <Copy data-icon="inline-start" />
            {copiar.isPending ? "Copiando..." : "Copiar cursos"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
