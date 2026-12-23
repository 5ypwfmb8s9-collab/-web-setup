// Vorschau auf dem Brett: eine Zugfolge Schritt für Schritt zeigen, ohne die Partie zu verändern.
import { useCallback, useEffect, useState } from 'react'
import type { Folgezug } from '../coach/folge'
import { spiele, spieleZug } from '../ton/ton'

export interface Vorschau {
  folge: Folgezug[]
  /** 0 = Stellung vor dem ersten Zug der Folge. */
  schritt: number
}

const TAKT_MS = 1150

/** `basis` ändert sich mit jeder neuen Stellung. Eine Vorschau gilt nur für die Stellung, aus der sie stammt. */
export function useVorschau(basis: string) {
  const [stand, setStand] = useState<(Vorschau & { basis: string; laeuft: boolean }) | null>(null)
  const aktiv = stand && stand.basis === basis ? stand : null

  const zeige = useCallback((folge: Folgezug[], schritt: number, laeuft = false) => {
    const n = Math.max(0, Math.min(folge.length, schritt))
    if (n > 0) spieleZug(folge[n - 1].zug)
    else spiele('zug')
    setStand({ basis, folge, schritt: n, laeuft: laeuft && n < folge.length })
  }, [basis])
  const schliesse = useCallback(() => setStand(null), [])
  const abspielen = useCallback((folge: Folgezug[]) => {
    const laufend = aktiv?.folge === folge ? aktiv : null
    if (laufend?.laeuft) {
      setStand({ ...laufend, laeuft: false })
      return
    }
    const start = laufend && laufend.schritt < folge.length ? laufend.schritt : 0
    zeige(folge, start + 1, true)
  }, [aktiv, zeige])

  useEffect(() => {
    if (!aktiv?.laeuft) return
    const t = setTimeout(() => zeige(aktiv.folge, aktiv.schritt + 1, true), TAKT_MS)
    return () => clearTimeout(t)
  }, [aktiv, zeige])

  return { aktiv, zeige, schliesse, abspielen, laeuft: aktiv?.laeuft ?? false }
}
