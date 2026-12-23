// Alles, was für die Aufstellung zählt, aus dem Speicher der App.
import { useEffect, useMemo, useState } from 'react'
import { usePartie } from '../partie/laufend'
import { useAktivitaeten } from '../speicher/aktivitaeten'
import { useEinstellung } from '../speicher/einstellungen'
import { partienLesen, type GespeichertePartie } from '../speicher/partien'
import { aufstellung, type ZielStand } from './aufstellung'

/** Alle Ziele mit ihrem Stand, null solange die Partien noch gelesen werden. */
export function useAufstellung(): ZielStand[] | null {
  const aktivitaeten = useAktivitaeten()
  const lektionen = useEinstellung('lektionen')
  const eroeffnungen = useEinstellung('eroeffnungen')
  const { rekord } = useEinstellung('sturm')
  const [partien, setPartien] = useState<GespeichertePartie[] | null>(null)
  // Nach jeder beendeten Partie und nach jeder Übung kann eine neue Partie oder Auswertung im Speicher liegen.
  const beendet = usePartie()?.ende ?? null
  useEffect(() => {
    let da = true
    void partienLesen().then((p) => da && setPartien(p))
    return () => { da = false }
  }, [beendet, aktivitaeten])
  return useMemo(
    () => (partien ? aufstellung({ aktivitaeten, lektionen, eroeffnungen, sturmRekord: rekord, partien }) : null),
    [aktivitaeten, lektionen, eroeffnungen, rekord, partien],
  )
}
