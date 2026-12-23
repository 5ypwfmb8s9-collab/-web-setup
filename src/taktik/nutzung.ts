// Aufgabendaten in der Oberfläche.
import { useEffect, useState } from 'react'
import { ladeAufgaben, type Raetsel } from './aufgaben'

let bereit: Raetsel[] | null = null

export interface AufgabenStand {
  alle: Raetsel[] | null
  fehler: boolean
  erneut: () => void
}

export function useAufgaben(): AufgabenStand {
  const [alle, setAlle] = useState(bereit)
  const [fehler, setFehler] = useState(false)
  const [versuch, setVersuch] = useState(0)
  useEffect(() => {
    if (bereit) return
    let aktiv = true
    ladeAufgaben().then(
      (a) => {
        bereit = a
        if (aktiv) setAlle(a)
      },
      () => aktiv && setFehler(true),
    )
    return () => {
      aktiv = false
    }
  }, [versuch])
  return {
    alle, fehler,
    erneut: () => {
      setFehler(false)
      setVersuch((n) => n + 1)
    },
  }
}
