import { useState, type ReactNode } from 'react'
import { BookOpen, Check, Repeat } from 'lucide-react'
import { DEFAULT_POSITION } from 'chess.js'
import { Segmente } from '../bausteine/Bedienung'
import { Liste, Ueberschrift, Zeile } from '../bausteine/Liste'
import { Unterseite } from '../bausteine/Rahmen'
import { Verweis } from '../bausteine/Verweis'
import { MiniBrett } from '../brett/MiniBrett'
import { GRUPPEN, KURSE, kennungDer, schritte, type Kurs } from '../eroeffnung/kurse'
import { ausVerzeichnis, naechsteWiederholung } from '../eroeffnung/lernstand'
import { lieblingeAus } from '../eroeffnung/lieblinge'
import { einfach, suchtext, useVerzeichnis } from '../eroeffnung/verzeichnis'
import { sanDeutsch } from '../game/notation'
import { useEinstellung } from '../speicher/einstellungen'
import { EintragZeile, Treffer } from './Verzeichnis'

/** Bleibt bis zum Schließen der App erhalten, damit man nach einer Eröffnung dort weitersucht. */
let gemerkt: { farbe: 'w' | 'b'; text: string } = { farbe: 'w', text: '' }

export function Eroeffnungen() {
  const gelernt = useEinstellung('eroeffnungen')
  const { verzeichnis } = useVerzeichnis()
  const lieblinge = lieblingeAus(useEinstellung('lieblinge'), verzeichnis)
  const [{ farbe, text }, setWahl] = useState(gemerkt)
  const waehle = (neu: Partial<typeof gemerkt>) => {
    gemerkt = { ...gemerkt, ...neu }
    setWahl(gemerkt)
  }
  const wiederholung = naechsteWiederholung(gelernt, verzeichnis)
  const gruppen = (Object.keys(GRUPPEN) as (keyof typeof GRUPPEN)[]).filter((g) => KURSE.some((k) => k.gruppe === g && k.farbe === farbe))
  return (
    <Unterseite titel="Eröffnungen" ziel="/lernen" suche={{ name: 'Eröffnung suchen', platzhalter: 'Name oder Züge wie e4 c5', wert: text, onChange: (neu) => waehle({ text: neu }) }}>
      {text.trim() ? <Treffer text={text} kurse={kursTreffer(text, gelernt)} /> : (
        <>
          <Verweis zu="/lernen/erkunden" className="-mx-4 flex items-stretch bg-karte transition-colors hover:bg-karte-hoch active:bg-karte-hoch breit:mx-0">
            <MiniBrett fen={DEFAULT_POSITION} className="w-[42%] max-w-[230px] shrink-0" />
            <span className="flex min-w-0 flex-1 flex-col p-4">
              <span className="font-titel text-[21px] leading-[25px] font-semibold">Selbst ausprobieren</span>
              <span className="mt-1.5 text-[15.5px] leading-[20px] text-leise">Zieh vom ersten Zug an und sieh, welche Eröffnung daraus wird.</span>
              <span className="mt-auto pt-3 text-[16px] font-medium text-weg">Erkunden</span>
            </span>
          </Verweis>
          <Liste className="mt-3">
            {wiederholung && <Zeile icon={Repeat} titel="Wiederholen" text={wiederholung.name} aktion="Üben" zu={wiederholung.zu} />}
            <Zeile
              icon={BookOpen}
              titel="Alle Eröffnungen"
              text="Zum Nachschlagen und Üben"
              wert={gelernt.some((k) => k.startsWith('v:')) ? `${ausVerzeichnis(gelernt).size} gelernt` : undefined}
              zu="/lernen/verzeichnis"
            />
          </Liste>

          {lieblinge.length > 0 && (
            <section aria-label="Deine Lieblinge">
              <Ueberschrift>Deine Lieblinge</Ueberschrift>
              <Liste>
                {lieblinge.map((l) => ('kurs' in l ? <KursZeile key={l.kurs.id} k={l.kurs} gelernt={gelernt} />
                  : <EintragZeile key={l.eintrag.id} e={l.eintrag} gelernt={ausVerzeichnis(gelernt).has(l.eintrag.id)} />))}
              </Liste>
            </section>
          )}

          <Ueberschrift>Zug für Zug erklärt</Ueberschrift>
          <Segmente name="Seite" wert={farbe} onChange={(neu) => waehle({ farbe: neu })} wahl={[{ wert: 'w', text: 'Mit Weiß' }, { wert: 'b', text: 'Mit Schwarz' }]} />
          {gruppen.map((g) => (
            <section key={g}>
              <h3 className="mt-6 mb-2 text-[17px] leading-[22px] font-semibold">{GRUPPEN[g]}</h3>
              <Liste>{KURSE.filter((k) => k.gruppe === g).map((k) => <KursZeile key={k.id} k={k} gelernt={gelernt} />)}</Liste>
            </section>
          ))}
        </>
      )}
    </Unterseite>
  )
}

/** Kurse, deren Name passt, und einzelne Varianten, wenn erst ihr Titel passt. */
function kursTreffer(text: string, gelernt: string[]): ReactNode[] {
  const worte = suchtext(text).split(' ').filter(Boolean)
  if (worte.length === 0) return []
  const passt = (name: string) => worte.every((w) => einfach(name).includes(w))
  return KURSE.flatMap((k) => (passt(k.name) ? [<KursZeile key={k.id} k={k} gelernt={gelernt} />] : k.linien.flatMap((l, i) => (passt(`${k.name} ${l.titel}`) ? [(
    <Zeile
      key={kennungDer(k, i)}
      feld={gelernt.includes(kennungDer(k, i)) ? <Check className="size-7" strokeWidth={2.6} /> : <Erstzug k={k} />}
      titel={l.titel}
      text={`Kurs: ${k.name}`}
      zu={`/lernen/eroeffnung/${k.id}/${i}`}
    />
  )] : []))))
}

/** Mit diesem Zug entscheidest du dich für die Eröffnung. */
const Erstzug = ({ k }: { k: Kurs }) => <span className="font-titel text-[20px] font-semibold">{sanDeutsch(schritte(k, 0)[k.farbe === 'w' ? 0 : 1][0])}</span>

function KursZeile({ k, gelernt }: { k: Kurs; gelernt: string[] }) {
  const n = k.linien.filter((_, i) => gelernt.includes(kennungDer(k, i))).length
  return (
    <Zeile
      feld={n === k.linien.length ? <Check className="size-7" strokeWidth={2.6} /> : <Erstzug k={k} />}
      titel={k.name}
      text={k.kurz}
      wert={n > 0 && n < k.linien.length ? `${n} von ${k.linien.length}` : undefined}
      zu={`/lernen/eroeffnung/${k.id}`}
    />
  )
}
