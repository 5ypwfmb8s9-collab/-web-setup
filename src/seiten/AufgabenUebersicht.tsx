import { useMemo, useState } from 'react'
import { History } from 'lucide-react'
import { useHeute } from '../fortschritt/heute'
import { Leer } from '../bausteine/Leer'
import { Kurve } from '../bausteine/Kurve'
import { Karte, Liste, Ueberschrift, Zeile } from '../bausteine/Liste'
import { Unterseite } from '../bausteine/Rahmen'
import { tagName } from '../fortschritt/datum'
import { staerkenUndSchwaechen, themenStand } from '../fortschritt/statistik'
import { useAktivitaeten } from '../speicher/aktivitaeten'
import { useEinstellung } from '../speicher/einstellungen'
import { THEMEN, istThema } from '../taktik/themen'
import { ThemenBalken } from './ThemenStand'

export function AufgabenUebersicht() {
  const aktivitaeten = useAktivitaeten()
  const { wertung } = useEinstellung('taktikWertung')
  const { rekord } = useEinstellung('sturm')
  const heute = useHeute()
  const versuche = useMemo(() => aktivitaeten.filter((a) => a.typ === 'taktik'), [aktivitaeten])
  const gewertet = useMemo(() => versuche.filter((a) => a.wertung !== undefined && !a.hilfe && !a.wiederholt), [versuche])
  const stand = useMemo(() => themenStand(aktivitaeten), [aktivitaeten])
  const { staerken, schwaechen } = staerkenUndSchwaechen(stand)
  const gezeigt = new Set([...staerken, ...schwaechen].map((s) => s.thema))
  const rest = stand.filter((s) => !gezeigt.has(s.thema) && istThema(s.thema))
  const richtig = versuche.filter((a) => a.richtig).length
  const [punkt, setPunkt] = useState<number | null>(null)

  if (versuche.length === 0) {
    return (
      <Unterseite titel="Aufgabenübersicht" ziel="/aufgaben">
        <Leer figuren={[{ s: 0, z: 0, farbe: 'b', art: 'k' }, { s: 2, z: 0, farbe: 'b', art: 'q' }, { s: 1, z: 2, farbe: 'w', art: 'n' }]} weg={[[0, 0], [2, 0]]} titel="Wo stehst du?" knopf="Erste Aufgabe lösen" zu="/aufgaben/t/mix">
          <p>Löse ein paar Aufgaben, dann siehst du hier deine Wertung, deine Stärken und deine Schwächen.</p>
        </Leer>
      </Unterseite>
    )
  }

  const werte = gewertet.map((a) => a.wertung!)
  const verlauf = werte.length > 0 ? werte.slice(-60) : [wertung]
  const ab = gewertet.length - verlauf.length
  const unterschied = verlauf.length > 1 ? verlauf[verlauf.length - 1] - verlauf[0] : 0
  const zumPunkt = (i: number) => {
    const a = gewertet[ab + i]
    return `${istThema(a.thema) ? THEMEN[a.thema].name : 'Aufgabe'}, ${a.richtig ? 'gelöst' : 'nicht gelöst'}, ${tagName(a.zeit, heute)}`
  }
  return (
    <Unterseite titel="Aufgabenübersicht" ziel="/aufgaben">
      <Karte className="px-4 pt-3.5 pb-3.5">
        <p className="text-[16px] text-leise">Deine Wertung</p>
        <p className="font-titel text-[56px] leading-[60px] font-semibold tabular-nums">{punkt === null ? wertung : verlauf[punkt]}</p>
        <p className="min-h-5 text-[15px] leading-5 text-leise">
          {punkt !== null ? zumPunkt(punkt) : unterschied !== 0 ? `${unterschied > 0 ? '+' : '−'}${Math.abs(unterschied)} in den letzten ${verlauf.length} Aufgaben` : ''}
        </p>
        {verlauf.length > 1 && (
          <div className="mt-4">
            <Kurve
              werte={verlauf}
              gewaehlt={punkt}
              onWahl={setPunkt}
              name="Verlauf deiner Wertung"
              einheit={(w) => String(w)}
              titel={zumPunkt}
              enden={[tagName(gewertet[ab].zeit, heute), tagName(gewertet[gewertet.length - 1].zeit, heute)]}
            />
          </div>
        )}
      </Karte>

      <dl className="mt-5 flex justify-between gap-4 pr-4">
        {[
          ['Gelöst', String(richtig)],
          ['Trefferquote', `${Math.round((richtig / versuche.length) * 100)} %`],
          ['Sturmrekord', String(rekord)],
        ].map(([name, wert]) => (
          <div key={name} className="flex flex-col-reverse">
            <dt className="text-[15px] text-leise">{name}</dt>
            <dd className="font-titel text-[30px] leading-9 font-semibold tabular-nums">{wert}</dd>
          </div>
        ))}
      </dl>
      <Liste className="mt-5">
        <Zeile icon={History} titel="Aufgabenverlauf" text="Frühere Aufgaben noch einmal lösen" zu="/aufgaben/verlauf" />
      </Liste>

      {schwaechen.length > 0 && <><Ueberschrift>Das solltest du üben</Ueberschrift><ThemenBalken stand={schwaechen} /></>}
      {staerken.length > 0 && <><Ueberschrift>Das kannst du schon gut</Ueberschrift><ThemenBalken stand={staerken} /></>}
      {rest.length > 0 && <><Ueberschrift>{gezeigt.size > 0 ? 'Weitere Themen' : 'Deine Themen'}</Ueberschrift><ThemenBalken stand={[...rest].sort((a, b) => b.gesamt - a.gesamt)} /></>}
      {stand.length > 0 && <p className="mt-4 text-[14.5px] leading-[19px] text-leise">Aufgaben mit Tipp und Wiederholungen zählen hier nicht mit.</p>}
    </Unterseite>
  )
}
