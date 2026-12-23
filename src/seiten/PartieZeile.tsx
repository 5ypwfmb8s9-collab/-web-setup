import { Zeile } from '../bausteine/Liste'
import { figurBild } from '../brett/figuren'
import type { GespeichertePartie } from '../speicher/partien'

const ERGEBNIS = { sieg: 'Gewonnen', niederlage: 'Verloren', remis: 'Remis' }

/** Beendete Partie in einer Liste. Der König zeigt deine Farbe. Antippen öffnet die Analyse. */
export function PartieZeile({ p }: { p: GespeichertePartie }) {
  const datum = new Date(p.datum).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' })
  const zuege = Math.ceil(p.uci.length / 2)
  const genau = p.auswertung?.genauigkeit && p.farbe ? `${Math.round(p.auswertung.genauigkeit[p.farbe])} %` : undefined
  return (
    <Zeile
      feld={<img src={figurBild(p.farbe ?? 'w', 'k')} alt="" className="size-12" />}
      titel={`${p.ergebnis ? ERGEBNIS[p.ergebnis] : 'Partie'} gegen Stockfish`}
      text={`${p.stufe}, ${zuege} ${zuege === 1 ? 'Zug' : 'Züge'}, ${datum}`}
      wert={genau}
      zu={`/analyse/${p.id}`}
    />
  )
}
