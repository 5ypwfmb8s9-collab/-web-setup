import { useMemo, useState } from 'react'
import { Knopf } from '../bausteine/Bedienung'
import { Liste, Ueberschrift, Zeile } from '../bausteine/Liste'
import { Unterseite } from '../bausteine/Rahmen'
import { KURSE, kennungDer, zuegeDer, type Kurs } from '../eroeffnung/kurse'
import { ausVerzeichnis } from '../eroeffnung/lernstand'
import { lieblingeAus } from '../eroeffnung/lieblinge'
import { eintragDer, einfach, ladeVerzeichnis, suchtext, useVerzeichnis, type Familie } from '../eroeffnung/verzeichnis'
import { zugfolge } from '../game/notation'
import { useGesehen } from '../speicher/aktivitaeten'
import { useEinstellung } from '../speicher/einstellungen'
import { jeEroeffnung } from '../taktik/aufgaben'
import { useAufgaben } from '../taktik/nutzung'
import { Zugfeld } from './Verzeichnis'

/** Taktik nach Eröffnung: Was man selbst gelernt oder mit einem Herz gemerkt hat, steht oben. */
export function AufgabenEroeffnungen() {
  const { alle, fehler, erneut } = useAufgaben()
  const { verzeichnis, gestoert } = useVerzeichnis()
  const gesehen = useGesehen()
  const gelernt = useEinstellung('eroeffnungen')
  const lieblinge = useEinstellung('lieblinge')
  const [text, setText] = useState('')
  const je = useMemo(() => jeEroeffnung(alle ?? []), [alle])
  const deine = useMemo(() => {
    if (!verzeichnis) return new Set<string>()
    const ids = ausVerzeichnis(gelernt)
    const familieDer = (k: Kurs, i: number) => eintragDer(verzeichnis, zuegeDer(k, i))?.e.familie ?? ''
    return new Set([
      ...verzeichnis.eintraege.filter((e) => ids.has(e.id)).map((e) => e.familie),
      ...KURSE.flatMap((k) => k.linien.flatMap((_, i) => (gelernt.includes(kennungDer(k, i)) ? [familieDer(k, i)] : []))),
      ...lieblingeAus(lieblinge, verzeichnis).flatMap((l) => ('eintrag' in l ? [l.eintrag.familie] : l.kurs.linien.map((_, i) => familieDer(l.kurs, i)))),
    ])
  }, [verzeichnis, gelernt, lieblinge])
  const worte = suchtext(text).split(' ')
  const passend = verzeichnis?.familien.filter((f) => je.has(f.name) && worte.every((w) => einfach(f.name).includes(w))) ?? []
  const zeile = (f: Familie) => {
    const aufgaben = je.get(f.name)!
    const n = aufgaben.filter((r) => gesehen.has(r.id)).length
    return (
      <Zeile
        key={f.kurz}
        feld={<Zugfeld e={f.haupt} gelernt={n === aufgaben.length} />}
        titel={f.name}
        text={zugfolge(f.haupt.zuege.slice(0, f.haupt.laenge))}
        zu={`/aufgaben/e/${f.kurz}`}
      />
    )
  }
  const eigene = passend.filter((f) => deine.has(f.name))
  const andere = passend.filter((f) => !deine.has(f.name))
  return (
    <Unterseite titel="Taktik nach Eröffnung" ziel="/aufgaben" suche={{ name: 'Eröffnung suchen', platzhalter: 'Name, z. B. Sizilianisch', wert: text, onChange: setText }}>
      {fehler || gestoert ? (
        <div role="alert" className="mt-5">
          <p className="text-[16px] leading-[22px]">Die Aufgaben ließen sich nicht laden. Prüf deine Verbindung.</p>
          <Knopf className="mt-4" onClick={() => { erneut(); void ladeVerzeichnis() }}>Noch einmal versuchen</Knopf>
        </div>
      ) : !alle || !verzeichnis ? <p role="status" className="mt-5 text-[16px] text-leise">Aufgaben werden geladen …</p> : (
        <>
          <p role="status" className="text-[15px] leading-5 text-leise">{passend.length === 0 && 'Nichts gefunden. Such nach einem Teil des Namens wie „gambit“.'}</p>
          {eigene.length > 0 && <div className="-mt-6"><Ueberschrift>Deine Eröffnungen</Ueberschrift><Liste>{eigene.map(zeile)}</Liste></div>}
          {eigene.length > 0 && andere.length > 0 && <Ueberschrift>Weitere Eröffnungen</Ueberschrift>}
          <Liste>{andere.map(zeile)}</Liste>
        </>
      )}
    </Unterseite>
  )
}
