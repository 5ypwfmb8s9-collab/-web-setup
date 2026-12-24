import { useEffect, useRef, useState } from 'react'
import { CircleCheck, TriangleAlert } from 'lucide-react'
import { Knopf } from '../bausteine/Bedienung'
import { Ueberschrift } from '../bausteine/Liste'
import { Unterseite } from '../bausteine/Rahmen'
import { SpeicherWarnung } from '../bausteine/SpeicherWarnung'
import { tagVon } from '../fortschritt/statistik'
import { istIos, laeuftAlsApp } from '../installieren'
import { teileDatei } from '../partie/teilen'
import { useAktivitaeten } from '../speicher/aktivitaeten'
import { useEinstellung } from '../speicher/einstellungen'
import { partienLesen } from '../speicher/partien'
import { useGeladen, useSpeicherVerloren } from '../speicher/dauerhaft'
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
  const verloren = useSpeicherVerloren()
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
    if (r !== 'abgebrochen') setMeldung({ text: r === 'geteilt' ? 'Die Datei ist weitergegeben.' : 'Die Datei ist gespeichert.', gut: true })
  }
  async function einspielen(f: File) {
    const u = await spieleEin(await f.text().catch(() => ''))
    if (u === 'gestoert') setMeldung(GESTOERT)
    else setMeldung(u !== 'fremd' ? { text: ergebnisText(u), gut: true } : { text: 'Diese Datei stammt nicht von Zentrum. Wähle die, deren Name mit „zentrum-sicherung“ beginnt.', gut: false })
  }

  return (
    <Unterseite titel="Fortschritt mitnehmen" ziel="/mehr">
      <SpeicherWarnung />
      {geladen && !verloren && (
        <div className="flex gap-3 text-[16px] leading-[22px]">
          <CircleCheck aria-hidden="true" className="size-6 shrink-0 text-gut" />
          <div>
            <p className="font-medium">Zentrum speichert jeden Zug von selbst. Du musst nichts tun.</p>
            <p className="mt-0.5 text-leise">Bis jetzt: {zahl(uebungen, 'Übung', 'Übungen')}, {partien === null ? '…' : zahl(partien, 'Partie', 'Partien')}, {zahl(lektionsaufgaben, 'Lektionsaufgabe', 'Lektionsaufgaben')}</p>
          </div>
        </div>
      )}
      {dauerhaft === false && (
        <p className="mt-3 text-[15px] leading-[21px] text-leise">
          {laeuftAlsApp()
            ? 'Dein Gerät hat noch nicht zugesagt, die Daten dauerhaft zu behalten. Mit einer Datei bist du auf der sicheren Seite.'
            : 'Im Browser kann das Gerät die Daten löschen, wenn du länger nicht hier warst. Sicherer ist die installierte App.'}
        </p>
      )}

      <Ueberschrift>Auf ein neues Gerät</Ueberschrift>
      <p className="text-[16px] leading-[22px]">Speichere hier eine Datei und spiel sie auf dem neuen Gerät an dieser Stelle ein. Hast du dort auch schon geübt, kommt beides zusammen.{istIos() && !laeuftAlsApp() && ' So kommt dein Fortschritt auch aus Safari in die App.'}</p>
      <div className="mt-4 flex flex-col gap-2.5">
        <Knopf art="haupt" className="min-h-[50px] w-full" onClick={() => void speichere()}>Datei speichern</Knopf>
        <Knopf className="min-h-[50px] w-full" onClick={() => datei.current?.click()}>Datei einspielen</Knopf>
        <input
          ref={datei}
          type="file"
          accept=".json,application/json,text/plain"
          aria-label="Datei mit deinem Fortschritt"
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
