// Zeichnen auf dem Brett: Pfeile und farbige Felder wie bei chess.com. Mit der Maus geht es immer
// über die rechte Taste. Doppeltes Tippen zeichnet überall, ohne etwas einzuschalten: Es markiert das
// Feld, und wer beim zweiten Mal weiterzieht, bekommt einen Pfeil. Farben gibt es über den Stift.
import { useMemo, useState } from 'react'

export type Zeichenfarbe = 'orange' | 'rot' | 'gruen' | 'blau'

/** Ein Pfeil oder, wenn Anfang und Ende gleich sind, ein markiertes Feld. */
export interface Strich {
  von: string
  nach: string
  farbe: Zeichenfarbe
}

export const ZEICHENFARBEN: Record<Zeichenfarbe, { name: string; pfeil: string; feld: string; knopf: string }> = {
  orange: { name: 'Orange', pfeil: 'rgb(255 170 0 / 0.8)', feld: 'rgb(255 170 0 / 0.8)', knopf: '#ffaa00' },
  rot: { name: 'Rot', pfeil: 'rgb(248 85 63 / 0.8)', feld: 'rgb(235 97 80 / 0.8)', knopf: '#f8553f' },
  gruen: { name: 'Grün', pfeil: 'rgb(159 207 63 / 0.8)', feld: 'rgb(172 206 89 / 0.8)', knopf: '#9fcf3f' },
  blau: { name: 'Blau', pfeil: 'rgb(72 193 249 / 0.8)', feld: 'rgb(82 176 220 / 0.8)', knopf: '#48c1f9' },
}

/**
 * Farbe beim Zeichnen mit der Maus. Ohne Taste sind Pfeile orange und Felder rot, mit Umschalt
 * wird es grün, mit Alt blau. Strg tauscht Orange und Rot.
 */
export function mausfarbe(taste: { shiftKey: boolean; altKey: boolean; ctrlKey: boolean }, istFeld: boolean): Zeichenfarbe {
  if (taste.shiftKey) return 'gruen'
  if (taste.altKey) return 'blau'
  return istFeld === taste.ctrlKey ? 'orange' : 'rot'
}

/** Derselbe Strich noch einmal nimmt ihn weg, in einer anderen Farbe färbt er ihn um. */
export function mitStrich(striche: Strich[], neu: Strich): Strich[] {
  const alt = striche.find((s) => s.von === neu.von && s.nach === neu.nach)
  const rest = striche.filter((s) => s !== alt)
  return alt?.farbe === neu.farbe ? rest : [...rest, neu]
}

export interface Stift {
  /** Zeichnen mit dem Finger ist eingeschaltet, Figuren bleiben dann stehen. */
  an: boolean
  farbe: Zeichenfarbe
  striche: Strich[]
  kannZurueck: boolean
  setzeAn: (an: boolean) => void
  setzeFarbe: (farbe: Zeichenfarbe) => void
  zeichne: (strich: Strich) => void
  zurueck: () => void
  leere: () => void
}

const LEER: Strich[] = []

/** Die Zeichnung gehört zu einer Stellung. Mit dem nächsten Zug verschwindet sie. */
export function useStift(fen: string): Stift {
  const [an, setzeAn] = useState(false)
  const [farbe, setzeFarbe] = useState<Zeichenfarbe>('orange')
  const [gezeichnet, setGezeichnet] = useState<{ fen: string; schritte: Strich[][] }>({ fen, schritte: [] })
  let stand = gezeichnet
  if (stand.fen !== fen) {
    stand = { fen, schritte: [] }
    setGezeichnet(stand)
  }
  return useMemo(() => {
    const aendere = (f: (bisher: Strich[][]) => Strich[][]) => setGezeichnet((s) => (s.fen === fen ? { fen, schritte: f(s.schritte) } : s))
    const striche = stand.schritte.at(-1) ?? LEER
    return {
      an, farbe, striche, setzeAn, setzeFarbe,
      kannZurueck: stand.schritte.length > 0,
      zeichne: (strich) => aendere((s) => [...s, mitStrich(s.at(-1) ?? [], strich)]),
      zurueck: () => aendere((s) => s.slice(0, -1)),
      leere: () => { if (striche.length > 0) aendere((s) => [...s, []]) },
    }
  }, [an, farbe, stand, fen])
}
