import type { Einschaetzung } from '../analyse/elo'
import { Zeile } from '../bausteine/Liste'
import { figurBild } from '../brett/figuren'
import type { GespeichertePartie } from '../speicher/partien'

const ERGEBNIS = { sieg: 'Gewonnen', niederlage: 'Verloren', remis: 'Remis' }

/** Beendete Partie in einer Liste. Der König zeigt deine Farbe, die Zahl deine Elo. Antippen öffnet die Analyse. */
export function PartieZeile({ p, elo }: { p: GespeichertePartie; elo: Einschaetzung | undefined }) {
  const datum = new Date(p.datum).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' })
  const zuege = Math.ceil(p.uci.length / 2)
  return (
    <Zeile
      feld={<img src={figurBild(p.farbe ?? 'w', 'k')} alt="" className="size-12" />}
      titel={p.ergebnis ? ERGEBNIS[p.ergebnis] : 'Partie'}
      text={`${p.stufe}, ${zuege} ${zuege === 1 ? 'Zug' : 'Züge'}, ${datum}${elo?.mitHilfe ? ', mit Hilfe' : ''}`}
      wert={elo && `Elo ${elo.elo}`}
      zu={`/analyse/${p.id}`}
    />
  )
}
