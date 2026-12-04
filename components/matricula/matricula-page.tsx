"use client"

import { usePuedeLeer } from "@/hooks/use-permisos"
import { MatriculasTab } from "./matriculas-tab"

export default function MatriculaPage() {
  const puedeMatriculas = usePuedeLeer("MATRICULAS")

  return (
    <div className="flex flex-col gap-4">
      <div className="space-y-1">
        <h1 className="text-[20px] font-bold tracking-tight text-foreground">Matrícula</h1>
        <p className="text-[12px] font-medium leading-5 text-muted-foreground">
          Matrículas por año escolar y cambios de sección con historial.
        </p>
      </div>
      {puedeMatriculas && <MatriculasTab />}
    </div>
  )
}