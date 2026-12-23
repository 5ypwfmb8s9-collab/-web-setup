import { BookOpen, Check } from 'lucide-react'
import { Knopf } from '../bausteine/Bedienung'
import { Liste, Ueberschrift, Zeile } from '../bausteine/Liste'
import { TabSeite } from '../bausteine/Rahmen'
import { MiniBrett } from '../brett/MiniBrett'
import { KURSE, LINIEN } from '../eroeffnung/kurse'
import { ausKursen } from '../eroeffnung/lernstand'
import { KAPITEL, LEKTIONEN, type Lektion } from '../lektionen/daten'
import { gehe } from '../navigation'
import { useEinstellung } from '../speicher/einstellungen'

const zuegig = (fen: string) => (fen.split(' ')[1] === 'b' ? 'b' : 'w')

/** Wie viele Aufgaben einer Lektion sind gelöst? */
function geschafft(l: Lektion, geloest: string[]): number {
  return l.aufgaben.filter((_, i) => geloest.includes(`${l.id}:${i}`)).length
}

export function Lernen() {
  const geloest = useEinstellung('lektionen')
  const linien = ausKursen(useEinstellung('eroeffnungen')).length
  const fertig = LEKTIONEN.filter((l) => geschafft(l, geloest) === l.aufgaben.length)
  const naechste = LEKTIONEN.find((l) => !fertig.includes(l))
  return (
    <TabSeite titel="Lernen" neben={<span className="text-[16px] text-leise"><b className="text-[18px] font-semibold text-text tabular-nums">{fertig.length}</b> von {LEKTIONEN.length} geschafft</span>}>
      {naechste ? <Naechste l={naechste} neu={geloest.length === 0} /> : (
        <div className="bg-karte -mx-4 p-4 breit:mx-0">
          <h2 className="text-[21px] leading-[26px] font-semibold">Alle Lektionen geschafft</h2>
          <p className="mt-1 text-[16px] leading-[22px] text-leise">Übe jetzt Taktik und Strategie, oder wiederhole eine Lektion.</p>
          <Knopf art="haupt" className="mt-4" onClick={() => gehe('/aufgaben')}>Zu den Aufgaben</Knopf>
        </div>
      )}
      <Liste className="mt-5">
        <Zeile icon={BookOpen} titel="Eröffnungen" text={`${KURSE.length} Eröffnungen von Anfang an, jeder Zug erklärt`} wert={<span aria-label={`${linien} von ${LINIEN} Varianten gelernt`}>{linien}/{LINIEN}</span>} zu="/lernen/eroeffnungen" />
      </Liste>
      {KAPITEL.map((k) => {
        const lektionen = LEKTIONEN.filter((l) => l.kapitel === k)
        return (
          <section key={k}>
            <Ueberschrift neben={<span className="text-[15.5px] text-leise tabular-nums">{lektionen.filter((l) => fertig.includes(l)).length} von {lektionen.length}</span>}>{k}</Ueberschrift>
            <Liste>
              {lektionen.map((l) => {
                const n = geschafft(l, geloest)
                const alle = l.aufgaben.length
                return (
                  <Zeile
                    key={l.id}
                    feld={n === alle ? <Check className="size-7" strokeWidth={2.6} /> : <span className="font-titel text-[22px] font-semibold tabular-nums">{l.id}</span>}
                    titel={l.titel}
                    text={n === alle ? 'Geschafft' : n > 0 ? `${n} von ${alle} Aufgaben gelöst` : alle === 1 ? '1 Aufgabe' : `${alle} Aufgaben`}
                    zu={`/lernen/${l.id}`}
                  />
                )
              })}
            </Liste>
          </section>
        )
      })}
    </TabSeite>
  )
}

/** Die nächste offene Lektion mit ihrem Brett. */
function Naechste({ l, neu }: { l: Lektion; neu: boolean }) {
  const fen = l.aufgaben[0].fen
  return (
    <a
      href={`#/lernen/${l.id}`}
      onClick={(e) => { if (!e.metaKey && !e.ctrlKey) { e.preventDefault(); gehe(`/lernen/${l.id}`) } }}
      className="-mx-4 flex items-stretch bg-karte transition-colors hover:bg-karte-hoch breit:mx-0"
    >
      <MiniBrett fen={fen} unten={zuegig(fen)} className="w-[47%] max-w-[250px] shrink-0" />
      <span className="flex min-w-0 flex-1 flex-col p-4">
        <span className="font-titel text-[21px] leading-[25px] font-semibold">{l.titel}</span>
        <span className="mt-1.5 line-clamp-4 text-[15.5px] leading-[20px] text-leise">{l.text[0]}</span>
        <span className="mt-auto pt-3 text-[16px] font-medium text-weg">{neu ? `Mit Lektion ${l.id} beginnen` : `Weiter mit Lektion ${l.id}`}</span>
      </span>
    </a>
  )
}
