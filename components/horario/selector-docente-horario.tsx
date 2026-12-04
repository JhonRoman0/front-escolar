"use client"

import { useRef, useState } from "react"
import { Combobox } from "@base-ui/react/combobox"
import { Check, ChevronDown } from "lucide-react"

import type { FilterOption } from "@/components/shared/filter-select"
import { Input } from "@/components/ui/input"
import { coincideBusqueda, tokensBusqueda } from "@/lib/busqueda"

const TODOS: FilterOption = { value: "", label: "Todos" }

export function SelectorDocenteHorario({ opciones, valor, onChange }: {
  opciones: FilterOption[]
  valor: string
  onChange: (valor: string) => void
}) {
  const [busqueda, setBusqueda] = useState("")
  const inputRef = useRef<HTMLInputElement>(null)
  const terminos = tokensBusqueda(busqueda)
  const grupos = new Map<string, FilterOption[]>()
  for (const opcion of opciones) {
    const grupo = opcion.group ?? ""
    const items = grupos.get(grupo)
    if (items) items.push(opcion)
    else grupos.set(grupo, [opcion])
  }
  const items = [
    { label: "", items: [TODOS] },
    ...Array.from(grupos, ([label, items]) => ({ label, items })),
  ]
  const resultados = [
    items[0],
    ...items.slice(1)
      .map((grupo) => ({
        ...grupo,
        items: grupo.items.filter((opcion) => coincideBusqueda([opcion.label], terminos)),
      }))
      .filter((grupo) => grupo.items.length > 0),
  ]
  const seleccionado = opciones.find((opcion) => opcion.value === valor) ?? TODOS

  return (
    <Combobox.Root
      items={items}
      filteredItems={resultados}
      value={seleccionado}
      onValueChange={(opcion) => onChange(opcion?.value ?? "")}
      isItemEqualToValue={(a, b) => a.value === b.value}
      itemToStringLabel={(opcion) => opcion.label}
      inputValue={busqueda}
      onInputValueChange={(texto, detalle) => {
        if (detalle.reason === "input-change") setBusqueda(texto)
      }}
      onOpenChange={(abierto) => {
        if (!abierto) setBusqueda("")
      }}
      autoHighlight
    >
      <Combobox.Trigger
        type="button"
        className="flex h-8 w-[220px] items-center justify-between gap-1.5 rounded-lg border border-input bg-transparent pr-2 pl-2.5 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30 dark:hover:bg-input/50"
      >
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="text-muted-foreground">Docente:</span>
          <span className="truncate text-foreground">{seleccionado.label}</span>
        </span>
        <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      </Combobox.Trigger>
      <Combobox.Portal>
        <Combobox.Positioner align="start" sideOffset={4} className="z-[60] w-[min(26rem,calc(100vw-2rem))]">
          <Combobox.Popup initialFocus={inputRef} className="flex max-h-[var(--available-height)] flex-col rounded-md border bg-popover text-popover-foreground shadow-md">
            <div className="p-2">
              <Combobox.Input
                ref={inputRef}
                render={<Input />}
                aria-label="Buscar docente"
                placeholder="Buscar docente..."
              />
            </div>
            {resultados.length === 1 && (
              <p role="status" className="px-2 py-1 text-sm text-muted-foreground">
                No se encontraron docentes
              </p>
            )}
            <Combobox.List className="min-h-0 overflow-auto p-1">
              {(grupo: (typeof items)[number]) => (
                <Combobox.Group key={grupo.label} items={grupo.items}>
                  {grupo.label && (
                    <Combobox.GroupLabel className="px-2 py-1 text-xs text-muted-foreground">
                      {grupo.label}
                    </Combobox.GroupLabel>
                  )}
                  <Combobox.Collection>
                    {(opcion: FilterOption) => (
                      <Combobox.Item
                        key={opcion.value}
                        value={opcion}
                        className="flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-sm data-highlighted:bg-sidebar-accent data-highlighted:text-sidebar-accent-foreground"
                      >
                        {opcion.label}
                        <Combobox.ItemIndicator><Check className="size-4" /></Combobox.ItemIndicator>
                      </Combobox.Item>
                    )}
                  </Combobox.Collection>
                </Combobox.Group>
              )}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  )
}
