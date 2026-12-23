import { useMemo, useState } from 'react'
import { ChartNoAxesColumn, History, Timer } from 'lucide-react'
import { Knopf } from '../bausteine/Bedienung'
import { Karte, Ueberschrift, Zeile } from '../bausteine/Liste'
import { TabSeite } from '../bausteine/Rahmen'
import { useGesehen } from '../speicher/aktivitaeten'
import { useEinstellung } from '../speicher/einstellungen'
import { amZugText, aufgabeDesTages, aufgabenStellung, loeserFarbe, naechsteAufgabe, type Raetsel } from '../taktik/aufgaben'
import { useAufgaben } from '../taktik/nutzung'
import { TAGES_ICON, THEMA_ICON } from '../taktik/symbole'
import { THEMEN, THEMEN_GRUPPEN, type Thema } from '../taktik/themen'
import { BrettZeile } from './BrettZeile'

const zahl = (n: number) => n.toLocaleString('de-DE')

export function AufgabenListe() {
  const { alle, fehler, erneut } = useAufgaben()
  const { wertung } = useEinstellung('taktikWertung')
  const { rekord } = useEinstellung('sturm')
  return (
    <TabSeite titel="Aufgaben" neben={<span className="text-[15px] text-leise">Wertung <b className="ml-1 text-[17px] font-semibold text-text tabular-nums">{wertung}</b></span>}>
      <Karte>
        <Zeile icon={Timer} titel="Aufgaben-Sturm" text="Löse in 3 Minuten so viele Aufgaben wie möglich." zu="/aufgaben/sturm" wert={rekord > 0 ? rekord : undefined} />
        <Zeile icon={ChartNoAxesColumn} titel="Aufgabenübersicht" text="Deine Wertung, Stärken und Schwächen" zu="/aufgaben/uebersicht" />
        <Zeile icon={History} titel="Aufgabenverlauf" text="Sieh dir deine letzten Versuche noch einmal an." zu="/aufgaben/verlauf" />
      </Karte>
      {fehler && (
        <div className="mt-6 rounded-[13px] bg-karte p-4">
          <p>Die Aufgaben konnten nicht geladen werden. Prüf deine Verbindung und versuch es noch einmal.</p>
          <Knopf art="haupt" className="mt-3" onClick={erneut}>Erneut laden</Knopf>
        </div>
      )}
      {alle ? <Themen alle={alle} wertung={wertung} /> : !fehler && <p className="mt-6 text-leise">Aufgaben werden geladen …</p>}
    </TabSeite>
  )
}

function Themen({ alle, wertung }: { alle: Raetsel[]; wertung: number }) {
  const gesehen = useGesehen()
  const [heute] = useState(() => new Date())
  const tag = useMemo(() => aufgabeDesTages(alle, heute), [alle, heute])
  // Je Thema genau die Aufgabe, die beim Antippen aufgeht. Kein Thema zeigt dieselbe Stellung wie ein anderes.
  const vorschau = useMemo(() => {
    const vergeben = new Set<string>()
    const karte = new Map<Thema, Raetsel>()
    for (const t of ['mix' as Thema, ...THEMEN_GRUPPEN.flatMap((g) => g.themen)]) {
      const r = naechsteAufgabe(alle, t, wertung, new Set([...gesehen, ...vergeben])) ?? naechsteAufgabe(alle, t, wertung, gesehen)
      if (!r) continue
      vergeben.add(r.id)
      karte.set(t, r)
    }
    return karte
  }, [alle, wertung, gesehen])

  const zeile = (t: Thema) => {
    const r = vorschau.get(t)
    if (!r) return null
    const s = aufgabenStellung(r)
    const farbe = loeserFarbe(r)
    return <BrettZeile key={t} zu={`/aufgaben/t/${t}/${r.id}`} fen={s.fen} unten={farbe} letzter={s.letzter} titel={THEMEN[t].name} text={THEMEN[t].text} icon={THEMA_ICON[t]} fuss={amZugText(farbe)} />
  }
  const tagesStellung = tag && aufgabenStellung(tag)

  return (
    <>
      <Ueberschrift>Schachtaktik-Trainer</Ueberschrift>
      <div className="flex flex-col">
        {tag && tagesStellung && (
          <BrettZeile zu="/aufgaben/tag" fen={tagesStellung.fen} unten={loeserFarbe(tag)} letzter={tagesStellung.letzter} titel="Aufgabe des Tages" grosserText text={`${zahl(tag.gespielt)} mal gespielt`} icon={TAGES_ICON} iconFarbe="#a86d22" fuss={gesehen.has(tag.id) ? 'Schon gelöst' : amZugText(loeserFarbe(tag))} />
        )}
        {zeile('mix')}
      </div>
      {THEMEN_GRUPPEN.map((g) => (
        <section key={g.titel}>
          <Ueberschrift>{g.titel}</Ueberschrift>
          {g.themen.map(zeile)}
        </section>
      ))}
    </>
  )
}
