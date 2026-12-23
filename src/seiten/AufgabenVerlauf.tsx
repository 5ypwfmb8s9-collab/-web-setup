import { useMemo, useState } from 'react'
import { CircleCheck, CircleX, Lightbulb, RotateCcw } from 'lucide-react'
import { Knopf } from '../bausteine/Bedienung'
import { Liste, Ueberschrift, Zeile } from '../bausteine/Liste'
import { Unterseite } from '../bausteine/Rahmen'
import { tagName } from '../fortschritt/datum'
import { offeneFehler, tagVon, type Aktivitaet } from '../fortschritt/statistik'
import { gehe } from '../navigation'
import { useAktivitaeten } from '../speicher/aktivitaeten'
import type { Raetsel } from '../taktik/aufgaben'
import { useAufgaben } from '../taktik/nutzung'
import { THEMEN, istThema } from '../taktik/themen'
import { BrettKachel, KACHELN } from './BrettKachel'

const SEITE = 36

export function AufgabenVerlauf() {
  const { alle } = useAufgaben()
  const aktivitaeten = useAktivitaeten()
  const [heute] = useState(() => new Date())
  const [anzahl, setAnzahl] = useState(SEITE)
  const nachId = useMemo(() => new Map(alle?.map((r) => [r.id, r])), [alle])
  const versuche = useMemo(() => aktivitaeten.filter((a) => a.typ === 'taktik' && a.raetselId).sort((a, b) => b.zeit.localeCompare(a.zeit)), [aktivitaeten])
  const offen = useMemo(() => offeneFehler(aktivitaeten).filter((id) => nachId.has(id)), [aktivitaeten, nachId])
  const tage = useMemo(() => {
    const gruppen: { tag: string; name: string; eintraege: { a: Aktivitaet; r: Raetsel }[] }[] = []
    for (const a of versuche.slice(0, anzahl)) {
      const r = nachId.get(a.raetselId!)
      if (!r) continue
      const tag = tagVon(a.zeit)
      if (gruppen.at(-1)?.tag !== tag) gruppen.push({ tag, name: tagName(a.zeit, heute), eintraege: [] })
      gruppen[gruppen.length - 1].eintraege.push({ a, r })
    }
    return gruppen
  }, [versuche, anzahl, nachId, heute])

  return (
    <Unterseite titel="Aufgabenverlauf" ziel="/aufgaben">
      {versuche.length === 0 && (
        <div className="pt-8 text-center">
          <p className="text-[17px] leading-6">Hier findest du jede Aufgabe wieder, die du versucht hast.</p>
          <Knopf art="haupt" className="mt-5 w-full" onClick={() => gehe('/aufgaben/t/mix')}>Erste Aufgabe lösen</Knopf>
        </div>
      )}
      {offen.length > 0 && (
        <Liste className="mt-1">
          <Zeile icon={RotateCcw} titel="Fehler wiederholen" text={offen.length === 1 ? 'Eine Aufgabe hast du noch nicht allein gelöst.' : `${offen.length} Aufgaben hast du noch nicht allein gelöst.`} zu={`/aufgaben/fehler/${offen[0]}`} />
        </Liste>
      )}
      {alle && tage.map((g) => (
        <section key={g.tag}>
          <Ueberschrift>{g.name}</Ueberschrift>
          <ul className={KACHELN}>
            {g.eintraege.map(({ a, r }) => {
              const name = istThema(a.thema) ? THEMEN[a.thema].name : 'Aufgabe'
              const ausgang = !a.richtig ? 'Nicht gelöst' : a.hilfe ? 'Mit Tipp gelöst' : 'Gelöst'
              return (
                <BrettKachel
                  key={a.zeit + r.id}
                  r={r}
                  name={name}
                  label={`${name}, ${ausgang}, Wertung ${r.wertung}. Noch einmal ansehen`}
                  icon={!a.richtig ? CircleX : a.hilfe ? Lightbulb : CircleCheck}
                  farbe={!a.richtig ? 'text-schlecht' : a.hilfe ? 'text-weg' : 'text-gut'}
                />
              )
            })}
          </ul>
        </section>
      ))}
      {versuche.length > anzahl && <Knopf className="mt-5 w-full" onClick={() => setAnzahl((n) => n + SEITE)}>Mehr anzeigen</Knopf>}
    </Unterseite>
  )
}
