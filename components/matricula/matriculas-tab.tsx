"use client"

import { useState } from "react"
import { toast } from "sonner"
import { FileDown, History, Pencil, Plus, Receipt, Trash2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { Card, CardContent } from "@/components/ui/card"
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
import { Badge } from "@/components/ui/badge"
import { paginarFilas, TablaPaginacion } from "@/components/shared/paginacion-tabla"
import { BuscadorTabla } from "@/components/shared/buscador-tabla"
import { FilterSelect } from "@/components/shared/filter-select"
import { BotonLimpiarFiltros } from "@/components/shared/boton-limpiar-filtros"
import { ACCESO, anioParaFiltro, estadoAnioTexto, OPCIONES_ESTADO_ACCESO } from "@/lib/api/academico"
import {
  FilasCargando,
  MensajeSinDatos,
} from "@/components/shared/table-helpers"
import { useCrudMatriculas, useMatriculas, useMatriculasParaFiltrar } from "@/hooks/use-matricula"
import { useDebouncedValue } from "@/hooks/use-debounce"
import { coincideBusqueda, tokensBusqueda } from "@/lib/busqueda"
import { usePuede } from "@/hooks/use-permisos"
import { useAniosEscolares, useGradosPorNivel, useNiveles, useSeccionesPorGrado, useTurnos } from "@/hooks/use-academico"
import {
  ANIO_POR_COMENZAR,
  ETIQUETA_TIPO_INGRESO,
  TIPO_INGRESO_OPCIONES,
  VARIANTE_TIPO_INGRESO,
  type MatriculaResponse,
  type TipoIngresoMatricula,
} from "@/lib/api/matricula"
import { reportesApi } from "@/lib/api/reportes"
import { descargarTabla, tablaMatriculas, type FormatoReporte } from "@/lib/reportes/tablas"
import { ReporteModal } from "@/components/reportes/reporte-modal"
import { useFiltrosAcademicos } from "@/components/reportes/use-filtros-academicos"
import { formatoSoles } from "./campos-pago"
import { EditarMatriculaDialog } from "./editar-matricula-dialog"
import { BotonFicha } from "./boton-ficha"
import { HistorialDialog } from "./historial-dialog"
import { NuevaMatriculaDialog } from "./nueva-matricula-dialog"
import { PagosDialog } from "./pagos-dialog"

const TAMANIO_PAGINA = 10

export function MatriculasTab() {
  const [page, setPage] = useState(0)
  const [busqueda, setBusqueda] = useState("")
  const busquedaDebounced = useDebouncedValue(busqueda, 300)
  const hayBusqueda = Boolean(busqueda.trim())
  const terminos = tokensBusqueda(hayBusqueda ? busquedaDebounced : "")
  const [filtroEstado, setFiltroEstado] = useState("")
  const [filtroIngreso, setFiltroIngreso] = useState<TipoIngresoMatricula | "">("")
  const [idAnioElegido, setIdAnioElegido] = useState<number | null>(null)
  const { data: aniosEscolares = [], isLoading: cargandoAnios } = useAniosEscolares()
  const anioDefecto = anioParaFiltro(aniosEscolares)
  const idAnio = idAnioElegido ?? anioDefecto?.idAnio
  const [nivel, setNivel] = useState("")
  const [grado, setGrado] = useState("")
  const [seccion, setSeccion] = useState("")
  const [turno, setTurno] = useState("")
  const { data: niveles = [] } = useNiveles()
  const { data: grados = [] } = useGradosPorNivel(Number(nivel) || null)
  const { data: secciones = [] } = useSeccionesPorGrado(Number(grado) || null)
  const { data: turnos = [] } = useTurnos()
  const gradosDelAnio = grados.filter((g) =>
    g.idAnio === idAnio || g.secciones.some((s) => s.idAnio === idAnio)
  )
  const seccionesDelAnio = secciones.filter((s) => s.idAnio === idAnio)
  const requiereListadoCompleto = Boolean(nivel || grado || seccion || turno) || hayBusqueda
  const idAcceso = filtroEstado ? Number(filtroEstado) : undefined
  const consultaPagina = useMatriculas(
    page, TAMANIO_PAGINA, idAcceso, idAnio,
    idAnio != null && !requiereListadoCompleto, filtroIngreso || undefined
  )
  const consultaCompleta = useMatriculasParaFiltrar(
    idAnio, idAcceso, filtroIngreso || undefined, requiereListadoCompleto
  )
  const consulta = requiereListadoCompleto ? consultaCompleta : consultaPagina
  const { isLoading: cargandoMatriculas, isError, refetch } = consulta
  const filasFiltradas = consultaCompleta.data?.filter((fila) =>
    (!nivel || fila.idNivel === Number(nivel)) &&
    (!grado || fila.idGrado === Number(grado)) &&
    (!seccion || fila.idGradoSeccion === Number(seccion)) &&
    (!turno || fila.idTurno === Number(turno)) &&
    coincideBusqueda([fila.alumno, fila.codigoAlumno, fila.documentoAlumno], terminos)
  )
  const data = requiereListadoCompleto
    ? filasFiltradas && paginarFilas(filasFiltradas, page)
    : consultaPagina.data
  const isLoading = cargandoAnios || cargandoMatriculas
  const crud = useCrudMatriculas()
  const puedeCrear = usePuede("MATRICULAS", "CREAR")
  const puedeActualizar = usePuede("MATRICULAS", "ACTUALIZAR")
  const puedeEliminar = usePuede("MATRICULAS", "ELIMINAR")
  const puedeExportar = usePuede("MATRICULAS", "IMPRIMIR_EXPORTAR")
  const puedeImprimirFicha = usePuede("MATRICULAS", "IMPRIMIR_FICHA")

  const [nuevaOpen, setNuevaOpen] = useState(false)
  const [editando, setEditando] = useState<MatriculaResponse | null>(null)
  const [pagos, setPagos] = useState<MatriculaResponse | null>(null)
  const [matriculaPorEliminar, setMatriculaPorEliminar] = useState<number | null>(null)
  const [historial, setHistorial] = useState<MatriculaResponse | null>(null)
  const [reporteOpen, setReporteOpen] = useState(false)
  const filtrosReporte = useFiltrosAcademicos()
  const [reporteEstado, setReporteEstado] = useState("")
  const [reporteIngreso, setReporteIngreso] = useState<TipoIngresoMatricula | "">("")

  async function handleDescargarReporte(
    formato: FormatoReporte,
    inicio: string,
    fin: string,
    filtros: Record<string, string>,
    contexto: { colegio: string; filtros: string[] }
  ) {
    const datos = await reportesApi.matriculas(inicio, fin, filtros)
    if (datos.length === 0) {
      toast.warning("No hay matrículas en el rango y filtros seleccionados")
      return
    }
    descargarTabla(formato, tablaMatriculas(datos, { inicio, fin, ...contexto }))
    toast.success(`Reporte ${formato.toUpperCase()} generado (${datos.length} registros)`)
  }

  const visibles = data?.content ?? []

  function cambiarEstadoFiltro(value: string) {
    setFiltroEstado(value)
    setPage(0)
  }

  function cambiarIngreso(value: string) {
    setFiltroIngreso(value as TipoIngresoMatricula | "")
    setPage(0)
  }

  function cambiarReporteIngreso(value: string) {
    setReporteIngreso(value as TipoIngresoMatricula | "")
  }

  const hayFiltros = requiereListadoCompleto || filtroEstado !== "" || filtroIngreso !== ""

  function restablecerAcademicos() {
    setNivel("")
    setGrado("")
    setSeccion("")
    setTurno("")
  }

  function limpiarFiltros() {
    setBusqueda("")
    restablecerAcademicos()
    setFiltroEstado("")
    setFiltroIngreso("")
    setPage(0)
  }
  async function handleEliminar(matricula: MatriculaResponse) {
    try {
      await crud.eliminar.mutateAsync(matricula.idMatricula)
      toast.success(
        `Matrícula de "${matricula.alumno}" (${matricula.grado} ${matricula.seccion}) eliminada`
      )
      if (visibles.length === 1 && page > 0) {
        setPage((p) => p - 1)
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Error al eliminar")
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <Card className="rounded-[20px] border-[0.80px] border-[#D9DBE9]">
        <CardContent className="flex flex-col gap-4 p-4">
          <div className="flex flex-wrap items-start gap-2">
            <div className="flex min-w-0 flex-1 basis-[28rem] flex-wrap items-center gap-2">
              <BuscadorTabla
                value={busqueda}
                onValueChange={(valor) => {
                  setBusqueda(valor)
                  setPage(0)
                }}
                placeholder="Buscar por alumno, código o DNI"
                className="min-w-0 basis-64 grow sm:max-w-[34.75rem]"
              />
              <FilterSelect
                value={filtroEstado}
                onValueChange={cambiarEstadoFiltro}
                options={OPCIONES_ESTADO_ACCESO}
                allLabel="Todos los estados"
                className="w-[180px] max-w-full shrink-0"
              />
              <FilterSelect
                value={filtroIngreso}
                onValueChange={cambiarIngreso}
                options={TIPO_INGRESO_OPCIONES}
                allLabel="Todos los ingresos"
                className="w-[180px] max-w-full shrink-0"
              />
            </div>
            {(puedeExportar || puedeCrear) && (
              <div className="flex flex-wrap items-center justify-end gap-2 ml-auto">
                {puedeExportar && (
                  <Button variant="outline" size="sm" className="h-8 rounded-[8px] border-[#A9A9AA] text-[12px]" onClick={() => {
                      filtrosReporte.iniciar({ idAnio: idAnio ?? null })
                      setReporteEstado(filtroEstado)
                      setReporteIngreso(filtroIngreso)
                      setReporteOpen(true)
                    }}>
                    <FileDown data-icon="inline-start" />
                    Generar reporte
                  </Button>
                )}
                {puedeCrear && (
                  <Button
                    variant="brand"
                    className="rounded-[8px] text-[12px] font-semibold"
                    onClick={() => setNuevaOpen(true)}
                  >
                    <Plus data-icon="inline-start" />
                    Nueva matrícula
                  </Button>
                )}
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-start gap-2">
            <div className="flex min-w-0 flex-1 basis-[24rem] flex-wrap items-center gap-2">
              <FilterSelect
                value={idAnio ? String(idAnio) : ""}
                onValueChange={(valor) => {
                  setIdAnioElegido(Number(valor))
                  setGrado("")
                  setSeccion("")
                  setPage(0)
                }}
                options={[...aniosEscolares]
                  .sort((a, b) => b.anio.localeCompare(a.anio))
                  .map((a) => ({ value: String(a.idAnio), label: `${a.anio} · ${estadoAnioTexto(a.estado)}` }))}
                includeAll={false}
                className="w-[180px] max-w-full shrink-0"
              />
              <FilterSelect
                value={nivel}
                onValueChange={(valor) => {
                  setNivel(valor)
                  setGrado("")
                  setSeccion("")
                  setPage(0)
                }}
                options={niveles.map((n) => ({ value: String(n.idNivel), label: n.nombre }))}
                allLabel="Todos los niveles"
                disabled={!idAnio}
                className="w-[180px] max-w-full shrink-0"
              />
              <FilterSelect
                value={grado}
                onValueChange={(valor) => {
                  setGrado(valor)
                  setSeccion("")
                  setPage(0)
                }}
                options={gradosDelAnio.map((g) => ({ value: String(g.idGrado), label: g.nombre }))}
                allLabel="Todos los grados"
                disabled={!nivel}
                className="w-[180px] max-w-full shrink-0"
              />
              <FilterSelect
                value={seccion}
                onValueChange={(valor) => {
                  setSeccion(valor)
                  setPage(0)
                }}
                options={seccionesDelAnio.map((s) => ({
                  value: String(s.idGradoSeccion),
                  label: seccionesDelAnio.some((otra) => otra.idGradoSeccion !== s.idGradoSeccion && otra.nombre === s.nombre)
                    ? `${s.nombre} · ${s.turno}`
                    : s.nombre,
                }))}
                allLabel="Todas las secciones"
                disabled={!grado}
                className="w-[180px] max-w-full shrink-0"
              />
              <FilterSelect
                value={turno}
                onValueChange={(valor) => {
                  setTurno(valor)
                  setPage(0)
                }}
                options={turnos.map((t) => ({ value: String(t.idTurno), label: t.nombre }))}
                allLabel="Todos los turnos"
                disabled={!idAnio}
                className="w-[180px] max-w-full shrink-0"
              />
            </div>
            <BotonLimpiarFiltros
              className="ml-auto"
              visible={hayFiltros}
              onClick={limpiarFiltros}
            />
          </div>

          <div className="overflow-x-auto rounded-[8px] border border-[#D9DBE9]">
            <Table>
            <TableHeader appearance="soft-gray">
              <TableRow>
                <TableHead>Alumno</TableHead>
                <TableHead>Apoderado</TableHead>
                <TableHead>Grado - Sección</TableHead>
                <TableHead>Turno</TableHead>
                <TableHead className="text-center">Año</TableHead>
                <TableHead className="text-right">Pago</TableHead>
                <TableHead>Observaciones</TableHead>
                <TableHead className="text-center">Estado</TableHead>
                <TableHead className="text-center">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <FilasCargando columnas={9} />
              ) : isError ? (
                <MensajeSinDatos columnas={9} mensaje="No se pudo cargar. Recarga la pantalla." />
              ) : !visibles.length ? (
                <MensajeSinDatos
                  columnas={9}
                  mensaje={
                    filtroEstado
                      ? filtroEstado === String(ACCESO.ACTIVO)
                        ? "No hay matrículas activas para mostrar."
                        : "No hay matrículas inactivas para mostrar."
                      : "Aún no hay matrículas."
                  }
                />
              ) : (
                visibles.map((matricula) => (
                  <TableRow key={matricula.idMatricula}>
                    <TableCell>
                      <p className="font-medium">{matricula.alumno}</p>
                      {matricula.tipoIngreso && (
                        <Badge variant={VARIANTE_TIPO_INGRESO[matricula.tipoIngreso]} className="my-1">
                          {ETIQUETA_TIPO_INGRESO[matricula.tipoIngreso]}
                        </Badge>
                      )}
                      <p className="font-mono text-xs text-muted-foreground">
                        {matricula.codigoAlumno}
                      </p>
                    </TableCell>
                    <TableCell className="text-xs">
                      {matricula.apoderado}
                    </TableCell>
                    <TableCell>
                      <p>{matricula.grado} {matricula.seccion}</p>
                      <p className="text-xs text-muted-foreground">{matricula.nivel}</p>
                    </TableCell>
                    <TableCell>{matricula.turno}</TableCell>
                    <TableCell className="text-center">{matricula.anio}</TableCell>
                    <TableCell className="text-right text-xs">
                      <div className="space-y-0.5">
                        <p>{formatoSoles(matricula.pagadoNeto)}</p>
                        <p className="text-muted-foreground">{matricula.metodoPago ?? "—"}</p>
                      </div>
                    </TableCell>
                    <TableCell className="max-w-[150px] truncate text-xs">
                      {matricula.observaciones || "—"}
                    </TableCell>
                    <TableCell className="text-center">
                      <EstadoBadge accesoId={matricula.accesoId} />
                    </TableCell>
                    <TableCell className="text-center">
                      <div className="flex justify-center gap-2">
                        <Tooltip>
                          <TooltipTrigger render={
                            <Button
                              variant="outline"
                              size="icon-sm"
                              aria-label={`Historial de ${matricula.alumno}`}
                              onClick={() => setHistorial(matricula)}
                              />
                          }>
                            <History />
                          </TooltipTrigger>
                          <TooltipContent>Historial de secciones</TooltipContent>
                        </Tooltip>
                        <Tooltip>
                          <TooltipTrigger render={
                            <Button
                              variant="outline"
                              size="icon-sm"
                              aria-label={`Pagos de ${matricula.alumno}`}
                              onClick={() => setPagos(matricula)}
                              />
                          }>
                            <Receipt />
                          </TooltipTrigger>
                          <TooltipContent>Pagos de matrícula</TooltipContent>
                        </Tooltip>
                        {puedeImprimirFicha && (
                          <BotonFicha idMatricula={matricula.idMatricula} alumno={matricula.alumno} />
                        )}
                        {puedeActualizar && (
                          <Tooltip>
                            <TooltipTrigger render={
                              <Button
                                variant="outline"
                                size="icon-sm"
                                aria-label={`Editar matrícula de ${matricula.alumno}`}
                                onClick={() => setEditando(matricula)}
                                />
                            }>
                              <Pencil />
                            </TooltipTrigger>
                            <TooltipContent>Editar matrícula</TooltipContent>
                          </Tooltip>
                        )}
                        {puedeEliminar && matricula.estadoAnio === ANIO_POR_COMENZAR && (
                          <>
                            <Tooltip>
                              <TooltipTrigger render={
                                <Button
                                  variant="outline"
                                  size="icon-sm"
                                  aria-label={`Eliminar matrícula de ${matricula.alumno}`}
                                  aria-haspopup="dialog"
                                  onClick={() => setMatriculaPorEliminar(matricula.idMatricula)}
                                />
                              }>
                                <Trash2 className="text-destructive" />
                              </TooltipTrigger>
                              <TooltipContent>Eliminar matrícula</TooltipContent>
                            </Tooltip>
                            <ConfirmarEliminar
                              open={matriculaPorEliminar === matricula.idMatricula}
                              onOpenChange={(open) => {
                                if (!open) setMatriculaPorEliminar(null)
                              }}
                              titulo="Eliminar matrícula"
                              descripcion={`Se eliminará la matrícula de "${matricula.alumno}" y se liberará su cupo. Si era su primera matrícula, también se quitan el alumno y los apoderados sin otros hijos. El pago no se devuelve.`}
                              onConfirm={() => handleEliminar(matricula)}
                            />
                          </>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
            </Table>
          </div>

          {isError && (
            <Button variant="outline" size="sm" onClick={() => refetch()}>
              Reintentar
            </Button>
          )}

          <TablaPaginacion data={data} onPage={setPage} />

          <NuevaMatriculaDialog
            open={nuevaOpen}
            onOpenChange={setNuevaOpen}
            onCreada={(matricula) => {
              // Muestra la matrícula recién creada aunque sea de otro año o estado.
              setIdAnioElegido(matricula.idAnio)
              restablecerAcademicos()
              setFiltroEstado("")
              setPage(0)
            }}
          />
          <EditarMatriculaDialog
            matricula={editando}
            open={!!editando}
            onOpenChange={(open) => {
              if (!open) setEditando(null)
            }}
          />
          <PagosDialog
            matricula={pagos}
            onOpenChange={(open) => {
              if (!open) setPagos(null)
            }}
          />

          {historial && (
            <HistorialDialog
              matricula={historial}
              open={!!historial}
              onOpenChange={(open) => {
                if (!open) setHistorial(null)
              }}
            />
          )}

          <ReporteModal
            open={reporteOpen}
            onOpenChange={setReporteOpen}
            titulo="Reporte de matrícula"
            descripcion="Descarga las matrículas del año en PDF o Excel."
            presets={["todo", "ultimos_7", "este_mes", "personalizado"]}
          etiquetaTodo="Todo el año escolar"
            filtros={[
              ...filtrosReporte.filtros,
              {
                id: "idAcceso",
                label: "Estado",
                opciones: OPCIONES_ESTADO_ACCESO,
                valor: reporteEstado,
                onChange: setReporteEstado,
              },
              {
                id: "tipoIngreso",
                label: "Tipo de ingreso",
                opciones: TIPO_INGRESO_OPCIONES,
                valor: reporteIngreso,
                onChange: cambiarReporteIngreso,
              },
            ]}
            onDescargar={handleDescargarReporte}
          />

        </CardContent>
      </Card>
    </div>
  )
}
