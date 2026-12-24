import { useEffect, useRef, useState } from 'react'
import { CircleCheck, TriangleAlert } from 'lucide-react'
import { Knopf } from '../bausteine/Bedienung'
import { Karte, Ueberschrift } from '../bausteine/Liste'
import { Unterseite } from '../bausteine/Rahmen'
import { SpeicherWarnung } from '../bausteine/SpeicherWarnung'
import { tagVon } from '../fortschritt/statistik'
import { istIos, laeuftAlsApp } from '../installieren'
import { teileDatei } from '../partie/teilen'
import { useAktivitaeten } from '../speicher/aktivitaeten'
import { useEinstellung } from '../speicher/einstellungen'
import { partienLesen } from '../speicher/partien'
import { useGeladen } from '../speicher/dauerhaft'
import { erstelleSicherung, spieleEin, type Umfang } from '../speicher/sicherung'

const zahl = (n: number, eins: string, viele: string) => `${n.toLocaleString('de-DE')} ${n === 1 ? eins : viele}`

function ergebnisText(u: Umfang): string {
  const teile = [
    u.uebungen > 0 && zahl(u.uebungen, 'Übung', 'Übungen'),
    u.sterne > 0 && zahl(u.sterne, 'Stern', 'Sterne'),
    u.partien > 0 && zahl(u.partien, 'Partie', 'Partien'),
    u.lektionsaufgaben > 0 && zahl(u.lektionsaufgaben, 'Lektionsaufgabe', 'Lektionsaufgaben'),
  ].filter((t) => t !== false)
  if (teile.length === 0) return u.geaendert ? 'Eingespielt. Dein Stand ist jetzt aktuell.' : 'Eingespielt. Alles aus dieser Datei war schon da.'
  return `Eingespielt. Neu dazugekommen: ${teile.join(', ')}.`
}

const GESTOERT = { text: 'Der Speicher des Geräts antwortet gerade nicht. Schließ Zentrum ganz, öffne es neu und versuch es dann noch einmal.', gut: false }

export function MehrSicherung() {
  const geladen = useGeladen()
  const uebungen = useAktivitaeten().length
  const lektionsaufgaben = useEinstellung('lektionen').length
  const [partien, setPartien] = useState<number | null>(null)
  const [dauerhaft, setDauerhaft] = useState<boolean | null>(null)
  const [meldung, setMeldung] = useState<{ text: string; gut: boolean } | null>(null)
  const datei = useRef<HTMLInputElement>(null)
  useEffect(() => {
    let da = true
    void partienLesen().then((p) => da && setPartien(p.length))
    void navigator.storage?.persisted?.().then((d) => da && setDauerhaft(d), () => undefined)
    return () => { da = false }
  }, [meldung, geladen])

  async function speichere() {
    const text = await erstelleSicherung()
    if (text === null) return setMeldung(GESTOERT)
    const r = await teileDatei(`zentrum-sicherung-${tagVon(new Date())}.json`, text, 'application/json')
    if (r !== 'abgebrochen') setMeldung({ text: r === 'geteilt' ? 'Die Sicherung ist weitergegeben.' : 'Die Sicherung ist gespeichert.', gut: true })
  }
  async function einspielen(f: File) {
    const u = await spieleEin(await f.text().catch(() => ''))
    if (u === 'gestoert') setMeldung(GESTOERT)
    else setMeldung(u !== 'fremd' ? { text: ergebnisText(u), gut: true } : { text: 'Das ist keine Sicherung von Zentrum. Wähle die Datei, deren Name mit „zentrum-sicherung“ beginnt.', gut: false })
  }

  return (
    <Unterseite titel="Fortschritt sichern" ziel="/mehr">
      <SpeicherWarnung />
      <p className="text-[15.5px] leading-[22px]">Zentrum speichert nach jeder Übung und jedem Zug von selbst auf diesem Gerät.</p>
      <Karte className="mt-4">
        <dl className="grid grid-cols-3 divide-x divide-linie text-center">
          {[[uebungen, 'Übungen'], [partien, 'Partien'], [lektionsaufgaben, 'Lektionsaufgaben']].map(([n, was]) => (
            <div key={was} className="flex flex-col-reverse px-1 py-3.5">
              <dt className="text-[13.5px] leading-[17px] text-leise">{was}</dt>
              <dd className="font-titel text-[26px] leading-8 font-semibold tabular-nums">{n === null ? '…' : n.toLocaleString('de-DE')}</dd>
            </div>
          ))}
        </dl>
      </Karte>
      {dauerhaft !== null && (
        <p className="mt-3 text-[14.5px] leading-5 text-leise">
          {dauerhaft ? 'Der Speicher ist als dauerhaft zugesagt. Das Gerät löscht ihn nicht von allein.' : laeuftAlsApp()
            ? 'Der Speicher ist noch nicht als dauerhaft zugesagt. Speichere ab und zu eine Datei, dann kann nichts passieren.'
            : 'Im Browser kann das Gerät diese Daten löschen, wenn du länger nicht hier warst. Sicherer ist die installierte App.'}
        </p>
      )}

      <Ueberschrift>Datei</Ueberschrift>
      <p className="text-[15px] leading-[21px]">Mit einer Datei nimmst du deinen Fortschritt auf ein anderes Gerät mit{istIos() ? ' oder aus Safari in die App, denn beide speichern getrennt' : ''}. Beim Einspielen kommt nur etwas dazu, deine Übungen und Partien hier bleiben. Die Wertung gilt von dem Gerät, auf dem du mehr Aufgaben gelöst hast.</p>
      <div className="mt-4 flex flex-col gap-2.5">
        <Knopf art="haupt" className="min-h-[50px] w-full" onClick={() => void speichere()}>Sicherung speichern</Knopf>
        <Knopf className="min-h-[50px] w-full" onClick={() => datei.current?.click()}>Sicherung einspielen</Knopf>
        <input
          ref={datei}
          type="file"
          accept=".json,application/json,text/plain"
          aria-label="Datei der Sicherung"
          tabIndex={-1}
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) void einspielen(f)
          }}
        />
      </div>
      <p role="status" className="mt-4 flex gap-2.5 text-[15.5px] leading-[22px]">
        {meldung && (meldung.gut ? <CircleCheck aria-hidden="true" className="size-[22px] shrink-0 text-gut" /> : <TriangleAlert aria-hidden="true" className="size-[22px] shrink-0 text-schlecht" />)}
        {meldung?.text}
      </p>
    </Unterseite>
  )
}
