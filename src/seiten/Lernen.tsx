import { CircleCheck, CircleDashed, GraduationCap } from 'lucide-react'
import { Karte, Ueberschrift, Zeile } from '../bausteine/Liste'
import { TabSeite } from '../bausteine/Rahmen'
import { KAPITEL, LEKTIONEN, type Lektion } from '../lektionen/daten'
import { useEinstellung } from '../speicher/einstellungen'
import { BrettZeile } from './BrettZeile'

const zuegig = (fen: string) => (fen.split(' ')[1] === 'b' ? 'b' : 'w')

/** Wie viele Aufgaben einer Lektion sind gelöst? */
function geschafft(l: Lektion, geloest: string[]): number {
  return l.aufgaben.filter((_, i) => geloest.includes(`${l.id}:${i}`)).length
}

export function Lernen() {
  const geloest = useEinstellung('lektionen')
  const fertig = LEKTIONEN.filter((l) => geschafft(l, geloest) === l.aufgaben.length)
  const naechste = LEKTIONEN.find((l) => !fertig.includes(l))
  return (
    <TabSeite titel="Lernen" neben={<span className="text-[15px] text-leise"><b className="text-[17px] font-semibold text-text">{fertig.length}</b> von {LEKTIONEN.length} geschafft</span>}>
      <Karte>
        {naechste
          ? <Zeile icon={GraduationCap} titel={fertig.length === 0 && geloest.length === 0 ? 'Mit Lektion 1 beginnen' : `Weiter mit Lektion ${naechste.id}`} text={naechste.titel} zu={`/lernen/${naechste.id}`} />
          : <Zeile icon={GraduationCap} titel="Alle Lektionen geschafft" text="Übe jetzt Taktik, oder wiederhole eine Lektion." zu="/aufgaben" />}
      </Karte>
      {KAPITEL.map((k) => {
        const lektionen = LEKTIONEN.filter((l) => l.kapitel === k)
        return (
          <section key={k}>
            <Ueberschrift neben={<span className="text-[14px] text-leise">{lektionen.filter((l) => fertig.includes(l)).length} von {lektionen.length}</span>}>{k}</Ueberschrift>
            {lektionen.map((l) => {
              const n = geschafft(l, geloest)
              const alle = l.aufgaben.length
              return (
                <BrettZeile
                  key={l.id}
                  zu={`/lernen/${l.id}`}
                  fen={l.aufgaben[0].fen}
                  unten={zuegig(l.aufgaben[0].fen)}
                  titel={`${l.id}. ${l.titel}`}
                  text={l.text[0]}
                  icon={n === alle ? CircleCheck : CircleDashed}
                  iconFarbe={n === alle ? 'var(--color-gut)' : n > 0 ? 'var(--color-orange)' : undefined}
                  fuss={n === alle ? 'Geschafft' : n > 0 ? `${n} von ${alle} Aufgaben gelöst` : alle === 1 ? '1 Aufgabe' : `${alle} Aufgaben`}
                />
              )
            })}
          </section>
        )
      })}
    </TabSeite>
  )
}
