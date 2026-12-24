// Gespeicherte Partien für die Oberfläche.
import { useEffect, useMemo, useState } from 'react'
import { einschaetzungen, eloSchnitt, type Einschaetzung } from '../analyse/elo'
import { partienLesen, type GespeichertePartie } from '../speicher/partien'

/** Alle Partien, die neueste zuerst. null, solange sie noch gelesen werden. Ändert sich `anlass`, werden sie neu gelesen. */
export function usePartien(anlass?: unknown): GespeichertePartie[] | null {
  const [partien, setPartien] = useState<GespeichertePartie[] | null>(null)
  useEffect(() => {
    let da = true
    void partienLesen().then((p) => da && setPartien(p))
    return () => { da = false }
  }, [anlass])
  return partien
}

/** Elo-Einschätzung je Partie und der Schnitt der letzten Partien ohne Hilfe. */
export function useElo(partien: GespeichertePartie[] | null): { zu: Map<string, Einschaetzung>; schnitt: number | null } {
  return useMemo(() => {
    const zu = einschaetzungen(partien ?? [])
    return { zu, schnitt: eloSchnitt(zu) }
  }, [partien])
}
