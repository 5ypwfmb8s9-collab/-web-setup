import { CircleCheck, CircleEqual, CircleX, Handshake, type LucideIcon } from 'lucide-react'
import { Zeile } from '../bausteine/Liste'
import type { GespeichertePartie } from '../speicher/partien'

const ERGEBNIS: Record<string, { icon: LucideIcon; farbe: string; text: string }> = {
  sieg: { icon: CircleCheck, farbe: 'var(--color-gut)', text: 'Gewonnen' },
  niederlage: { icon: CircleX, farbe: 'var(--color-schlecht)', text: 'Verloren' },
  remis: { icon: CircleEqual, farbe: '#a0a0a0', text: 'Remis' },
}

/** Beendete Partie in einer Liste. Antippen öffnet die Analyse. */
export function PartieZeile({ p }: { p: GespeichertePartie }) {
  const e = p.ergebnis ? ERGEBNIS[p.ergebnis] : { icon: Handshake, farbe: '#a0a0a0', text: 'Partie' }
  const datum = new Date(p.datum).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' })
  const zuege = Math.ceil(p.uci.length / 2)
  const genau = p.auswertung?.genauigkeit && p.farbe ? `${Math.round(p.auswertung.genauigkeit[p.farbe])} %` : undefined
  return <Zeile icon={e.icon} iconFarbe={e.farbe} titel={`${e.text} gegen Stockfish`} text={`${p.stufe}, ${zuege} ${zuege === 1 ? 'Zug' : 'Züge'}, ${datum}`} wert={genau} zu={`/analyse/${p.id}`} />
}
