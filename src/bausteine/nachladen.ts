// Daten, die erst beim ersten Gebrauch geladen werden, z. B. die Taktikaufgaben. So startet die App schnell.
import { useEffect, useState } from 'react'

export interface Nachgeladen<T> {
  alle: T | null
  fehler: boolean
  erneut: () => void
}

/** Macht aus einer Ladefunktion einen Hook. Einmal geladen, stehen die Daten sofort bereit. Mit `noetig = false` wird nichts geladen. */
export function nachgeladen<T>(lade: () => Promise<T>): (noetig?: boolean) => Nachgeladen<T> {
  let bereit: T | null = null
  return function useNachgeladen(noetig = true) {
    const [alle, setAlle] = useState(bereit)
    const [fehler, setFehler] = useState(false)
    const [versuch, setVersuch] = useState(0)
    useEffect(() => {
      if (bereit || !noetig) return
      let aktiv = true
      lade().then(
        (a) => {
          bereit = a
          if (aktiv) setAlle(() => a)
        },
        () => aktiv && setFehler(true),
      )
      return () => {
        aktiv = false
      }
    }, [versuch, noetig])
    return {
      alle: noetig ? (alle ?? bereit) : null,
      fehler,
      erneut: () => {
        setFehler(false)
        setVersuch((n) => n + 1)
      },
    }
  }
}
