import type { Chess, Color } from 'chess.js'
import { Blatt, Schalter } from '../bausteine/Bedienung'
import { Liste } from '../bausteine/Liste'
import { laeuferUrteile, zentrumsKontrolle } from '../lernen/felder'
import { FELDER_ARTEN, type FelderArt } from '../lernen/felderArten'

/** Text aus der Stellung, sobald eine Ansicht eingeschaltet ist, sonst die Erklärung. */
function text(art: FelderArt, erklaerung: string, an: boolean, spiel: Chess, ich: Color, felder: number): string {
  if (!an) return erklaerung
  if (art === 'laeufer') return laeuferUrteile(spiel, ich).map((u) => u.text).join(' ') || 'Es sind keine Läufer mehr auf dem Brett.'
  if (art === 'zentrum') {
    return zentrumsKontrolle(spiel).map((z) => `${z.feld}: du ${ich === 'w' ? z.weiss : z.schwarz}, Gegner ${ich === 'w' ? z.schwarz : z.weiss}`).join('. ') + '.'
  }
  return felder === 0 ? 'In dieser Stellung gibt es keine.' : erklaerung
}

export function FelderBlatt({ offen, onZu, an, onChange, spiel, ich, zahl }: {
  offen: boolean
  onZu: () => void
  an: ReadonlySet<FelderArt>
  onChange: (an: Set<FelderArt>) => void
  spiel: Chess
  ich: Color
  /** Wie viele Felder jede Ansicht gerade färbt. */
  zahl: (art: FelderArt) => number
}) {
  return (
    <Blatt titel="Felder auf dem Brett zeigen" offen={offen} onZu={onZu}>
      <Liste>
        {FELDER_ARTEN.map((f) => (
          <Schalter
            key={f.art}
            an={an.has(f.art)}
            titel={f.text}
            text={text(f.art, f.erklaerung, an.has(f.art), spiel, ich, an.has(f.art) ? zahl(f.art) : 0)}
            onChange={(ein) => {
              const neu = new Set(an)
              if (ein) neu.add(f.art)
              else neu.delete(f.art)
              onChange(neu)
            }}
          />
        ))}
      </Liste>
    </Blatt>
  )
}
