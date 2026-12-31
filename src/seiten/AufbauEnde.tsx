import { useEffect } from 'react'
import { Check, GraduationCap, X } from 'lucide-react'
import { EINHEIT, aufbauVersuche, koennensstand, offenePaare, type Koennensstand } from '../aufbau/auswahl'
import { AUFBAUTEN, MERKSAETZE, type Koennen } from '../aufbau/uebung'
import { Knopf } from '../bausteine/Bedienung'
import { Unterseite } from '../bausteine/Rahmen'
import { gehe } from '../navigation'
import { useAktivitaeten } from '../speicher/aktivitaeten'

/** Der Merksatz zu dem, was am seltensten gelingt. */
const RAT: Record<Koennen, string> = { figur: MERKSAETZE[1], feld: MERKSAETZE[3], folge: MERKSAETZE[2], zeit: MERKSAETZE[5] }
/** Ab so vielen Messungen sagt eine Quote etwas aus. */
const GENUG = 4

/** Nach sechs Stellungen: was ohne Hilfe gelang und woran es noch hakt. */
export function AufbauEnde({ onWeiter }: { onWeiter: () => void }) {
  const versuche = aufbauVersuche(useAktivitaeten())
  const einheit = versuche.slice(-EINHEIT)
  const leer = einheit.length === 0
  useEffect(() => { if (leer) gehe('/aufgaben/aufbau', { ersetzen: true, art: 'gleich' }) }, [leer])
  if (leer) return null
  const sauber = einheit.filter((a) => a.richtig).length
  const stand = koennensstand(versuche).filter((k) => k.gesamt > 0)
  const schwach = stand.filter((k) => k.gesamt >= GENUG).sort((a, b) => a.richtig / a.gesamt - b.richtig / b.gesamt)[0] as Koennensstand | undefined
  const offen = offenePaare(versuche)
  // Zeigt den nächsten Aufbau an, sobald er dazukommt.
  const neu = offen.length > offenePaare(versuche.slice(0, -EINHEIT)).length ? offen.at(-1) : undefined

  return (
    <Unterseite titel="Matt aufbauen" ziel="/aufgaben">
      <h2 className="font-titel text-[30px] leading-9 font-semibold">{sauber} von {einheit.length} ohne Hilfe</h2>
      <ul aria-label="Deine sechs Stellungen" className="mt-3 flex gap-1.5">
        {einheit.map((a, i) => (
          <li key={i} className={`flex h-9 flex-1 items-center justify-center rounded-lg ${a.richtig ? 'bg-gut text-tinte' : 'bg-karte text-leise'}`}>
            {a.richtig ? <Check aria-label="gelöst" className="size-5" strokeWidth={2.6} /> : <X aria-label="mit Hilfe oder Fehler" className="size-5" strokeWidth={2.2} />}
          </li>
        ))}
      </ul>
      {stand.length > 0 && (
        <section aria-label="Was du ohne Hilfe erkennst" className="mt-7">
          <h3 className="mb-1.5 text-[17px] font-semibold">Ohne Hilfe erkannt</h3>
          {stand.map((k) => (
            <div key={k.koennen} className="py-2">
              <p className="flex justify-between text-[16px] leading-[22px]"><span>{k.name}</span><span className="text-leise tabular-nums">{k.richtig} von {k.gesamt}</span></p>
              <span aria-hidden="true" className="mt-1.5 block h-2 overflow-hidden rounded-full bg-karte"><span className="block h-full rounded-full bg-weg" style={{ width: `${(k.richtig / k.gesamt) * 100}%` }} /></span>
            </div>
          ))}
        </section>
      )}
      {schwach && schwach.richtig < schwach.gesamt && <p className="mt-4 text-[16.5px] leading-6"><b className="font-semibold text-weg">Merke: </b>{RAT[schwach.koennen]}</p>}
      {neu && <p className="mt-4 text-[16.5px] leading-6"><b className="font-semibold text-weg">Neu dabei: {AUFBAUTEN[neu].name}. </b>{AUFBAUTEN[neu].idee}</p>}
      <Knopf art="haupt" className="mt-7 w-full" onClick={onWeiter}>Weiter üben</Knopf>
      <a href="#/lernen/21" className="mt-3 flex min-h-11 items-center justify-center gap-1.5 text-[16px] text-weg"><GraduationCap aria-hidden="true" className="size-[18px]" />Lektion: Matt vorbereiten</a>
    </Unterseite>
  )
}
