import { useEffect, useMemo, useState } from 'react'
import { Chess, type Move } from 'chess.js'
import { Check, CircleCheck, CircleX, Eye, Pencil, RotateCcw, Undo2 } from 'lucide-react'
import { Knopf } from '../bausteine/Bedienung'
import { Liste, Ueberschrift, Zeile } from '../bausteine/Liste'
import { BrettSeite, Kopf, Unterseite, Werkzeug, Werkzeugleiste } from '../bausteine/Rahmen'
import { Brett } from '../brett/Brett'
import { useStift } from '../brett/stift'
import { Stiftleiste } from '../brett/Stiftleiste'
import { ladeBuch, theorieZug } from '../eroeffnung/buch'
import { KURSE, kennungDer, schritte, zuegeDer, type Kurs } from '../eroeffnung/kurse'
import { sanDeutsch, spieleUci } from '../game/notation'
import { gehe, useOrt } from '../navigation'
import { warumUnerlaubt } from '../partie/regeln'
import { merkeAktivitaet } from '../speicher/aktivitaeten'
import { einstellung, setzeEinstellung, useEinstellung } from '../speicher/einstellungen'
import { spiele, spieleZug } from '../ton/ton'

const GEGNER_MS = 700
const FALSCH_MS = 900

export function Eroeffnungen() {
  const gelernt = useEinstellung('eroeffnungen')
  return (
    <Unterseite titel="Eröffnungen" ziel="/lernen">
      <p className="mb-1 text-[16px] leading-[22px] text-leise">Zug für Zug von der Grundstellung aus. Erst zeigt dir der Coach jeden Zug mit dem Grund, dann spielst du ihn aus dem Kopf.</p>
      {(['w', 'b'] as const).map((farbe) => (
        <section key={farbe}>
          <Ueberschrift>{farbe === 'w' ? 'Mit Weiß' : 'Mit Schwarz'}</Ueberschrift>
          <Liste>
            {KURSE.filter((k) => k.farbe === farbe).map((k) => {
              const n = k.linien.filter((_, i) => gelernt.includes(kennungDer(k, i))).length
              return (
                <Zeile
                  key={k.id}
                  feld={n === k.linien.length ? <Check className="size-7" strokeWidth={2.6} /> : <span className="font-titel text-[20px] font-semibold">{sanDeutsch(schritte(k, 0)[farbe === 'w' ? 0 : 1][0])}</span>}
                  titel={k.name}
                  text={k.kurz}
                  wert={<span aria-label={`${n} von ${k.linien.length} Varianten gelernt`}>{n}/{k.linien.length}</span>}
                  zu={`/lernen/eroeffnung/${k.id}`}
                />
              )
            })}
          </Liste>
        </section>
      ))}
    </Unterseite>
  )
}

export function EroeffnungSeite() {
  const { teile: [, , id, nr] } = useOrt()
  const kurs = KURSE.find((k) => k.id === id)
  const gelernt = useEinstellung('eroeffnungen')
  // Ohne Angabe geht es mit der ersten Variante weiter, die noch fehlt.
  const [offen] = useState(() => (kurs ? Math.max(0, kurs.linien.findIndex((_, i) => !gelernt.includes(kennungDer(kurs, i)))) : 0))
  const linie = nr === undefined ? offen : Number(nr)
  const gibtEs = kurs?.linien[linie] !== undefined
  useEffect(() => {
    if (!gibtEs) gehe('/lernen/eroeffnungen', { ersetzen: true })
  }, [gibtEs])
  return kurs && gibtEs ? <Training key={`${kurs.id}${linie}`} k={kurs} linie={linie} /> : null
}

type Rueckmeldung = { zug: Move; aufBrett: boolean; theorie: string | null }

function Training({ k, linie }: { k: Kurs; linie: number }) {
  const zuege = useMemo(() => zuegeDer(k, linie), [k, linie])
  const texte = useMemo(() => schritte(k, linie), [k, linie])
  const gelernt = useEinstellung('eroeffnungen')
  const [n, setN] = useState(0)
  /** Mit Pfeil und Erklärung, danach aus dem Kopf. */
  const [zeigen, setZeigen] = useState(true)
  const [hilfe, setHilfe] = useState(false)
  const [patzer, setPatzer] = useState(0)
  const [falsch, setFalsch] = useState<Rueckmeldung | null>(null)
  const [meldung, setMeldung] = useState<string | null>(null)
  const fertig = n === zuege.length
  const dran = !fertig && zuege[n].color === k.farbe
  const l = k.linien[linie]

  useEffect(() => { void ladeBuch() }, [])
  function spieleVor() {
    spieleZug(zuege[n])
    setHilfe(false)
    setFalsch(null)
    setMeldung(null)
    setN(n + 1)
    if (n + 1 < zuege.length) return
    if (!zeigen && patzer === 0) {
      const kennung = kennungDer(k, linie)
      const bisher = einstellung('eroeffnungen')
      if (!bisher.includes(kennung)) setzeEinstellung('eroeffnungen', [...bisher, kennung])
    }
    if (!zeigen) merkeAktivitaet({ typ: 'lektion', thema: 'Eröffnung', richtig: patzer === 0 })
    spiele('geschafft', 200)
  }
  useEffect(() => {
    if (fertig || dran) return
    // Beim Lernen bleibt Zeit, die Erklärung zum eigenen Zug zu lesen: Den Gegner zieht man selbst weiter.
    if (zeigen && n > 0) return
    const t = setTimeout(spieleVor, GEGNER_MS)
    return () => clearTimeout(t)
  })
  useEffect(() => {
    if (!falsch?.aufBrett) return
    const t = setTimeout(() => setFalsch({ ...falsch, aufBrett: false }), FALSCH_MS)
    return () => clearTimeout(t)
  }, [falsch])

  const stellung = n > 0 ? zuege[n - 1].after : zuege[0].before
  const fen = falsch?.aufBrett ? falsch.zug.after : stellung
  const stift = useStift(fen)
  const pfeil = dran && !falsch?.aufBrett && (zeigen || hilfe)

  function zieh(uci: string): boolean {
    const zug = spieleUci(new Chess(stellung), uci)
    if (!zug || !dran) return false
    if (zug.lan === zuege[n].lan) {
      spieleVor()
      return true
    }
    spieleZug(zug)
    spiele('falsch', 130)
    setMeldung(null)
    setPatzer(patzer + 1)
    setFalsch({ zug, aufBrett: true, theorie: theorieZug(zug.before, zug.after) })
    return false
  }
  function neu(mitPfeil: boolean) {
    setN(0)
    setZeigen(mitPfeil)
    setHilfe(false)
    setPatzer(0)
    setFalsch(null)
    setMeldung(null)
  }

  const letzter = n > 0 ? texte[n - 1] : null
  const nummer = (i: number) => `${Math.floor(i / 2) + 1}${i % 2 === 0 ? '.' : '. …'} ${sanDeutsch(zuege[i].san)}`
  const naechste = k.linien[linie + 1]
  return (
    <BrettSeite
      kopf={<Kopf titel={k.name} unter={k.linien.length > 1 ? `Variante ${linie + 1} von ${k.linien.length}: ${l.titel}` : l.titel} ziel="/lernen/eroeffnungen" />}
      brett={(
        <Brett
          fen={fen}
          unten={k.farbe}
          letzter={falsch?.aufBrett ? falsch.zug : (zuege[n - 1] ?? null)}
          amZug={dran && !falsch?.aufBrett ? k.farbe : null}
          onZug={(von, nach, um) => zieh(von + nach + (um ?? ''))}
          onUnerlaubt={(von, nach) => { spiele('unerlaubt'); setMeldung(warumUnerlaubt(stellung, von, nach)) }}
          symbole={falsch?.aufBrett ? [{ feld: falsch.zug.to, art: 'falsch' }] : []}
          pfeile={pfeil ? [{ von: zuege[n].from, nach: zuege[n].to, farbe: 'weg' }] : []}
          stift={stift}
        />
      )}
      seite={(
        <section aria-label="Eröffnung" className="rollen min-h-0 flex-1 px-4 pt-4 pb-4 text-[16px] leading-[22px]">
          {fertig ? (
            <div role="status">
              <div className="flex gap-3">
                <CircleCheck aria-hidden="true" className="size-8 shrink-0 text-gut" strokeWidth={1.8} />
                <p><b className="font-semibold">{zeigen ? 'So geht die Variante.' : patzer === 0 ? 'Aus dem Kopf gespielt.' : 'Geschafft, mit Hilfe.'}</b> {zeigen ? 'Spiel sie jetzt ohne Pfeile nach.' : patzer === 0 ? 'Diese Variante zählt als gelernt.' : 'Ohne Fehler und Hilfe zählt sie als gelernt.'}</p>
              </div>
              <p className="mt-3 border-t border-linie pt-3"><b className="font-semibold text-weg">So geht es weiter: </b>{l.danach}</p>
            </div>
          ) : (
            <>
              {letzter && <p className={dran && zeigen ? 'text-leise' : ''}><b className="font-semibold">{nummer(n - 1)} </b>{letzter[1]}</p>}
              {dran && zeigen && <p role="status" className="mt-2.5"><b className="font-semibold text-weg">Spiel {sanDeutsch(zuege[n].san)}. </b>{texte[n][1]}</p>}
              {dran && !zeigen && !falsch && <p role="status" className="mt-2.5 font-semibold">{hilfe ? `Der Zug ist ${sanDeutsch(zuege[n].san)}.` : 'Du bist am Zug. Wie geht es weiter?'}</p>}
              {falsch && (
                <div role="status" className="mt-3 flex gap-3">
                  <CircleX aria-hidden="true" className="size-8 shrink-0 text-schlecht" strokeWidth={1.8} />
                  <p>{falsch.theorie
                    ? `${sanDeutsch(falsch.zug.san)} wird auch gespielt${falsch.theorie === 'Eröffnungstheorie' ? '' : ` (${falsch.theorie})`}. In dieser Variante kommt ein anderer Zug.`
                    : `${sanDeutsch(falsch.zug.san)} gehört nicht zu dieser Variante.`} Versuch es noch einmal.</p>
                </div>
              )}
              {meldung && <p role="alert" className="mt-3 text-schlecht">{meldung}</p>}
            </>
          )}
          {k.linien.length > 1 && (fertig || n <= (k.farbe === 'w' ? 0 : 1)) && (
            <>
              <Ueberschrift>Andere Varianten</Ueberschrift>
              <Liste>
                {k.linien.map((x, i) => i !== linie && (
                  <Zeile
                    key={x.titel}
                    feld={gelernt.includes(kennungDer(k, i)) ? <Check className="size-6" strokeWidth={2.6} /> : <span className="font-titel text-[20px] font-semibold tabular-nums">{i + 1}</span>}
                    titel={x.titel}
                    text={gelernt.includes(kennungDer(k, i)) ? 'Gelernt' : undefined}
                    onClick={() => gehe(`/lernen/eroeffnung/${k.id}/${i}`, { ersetzen: true, art: 'gleich' })}
                  />
                ))}
              </Liste>
            </>
          )}
        </section>
      )}
      leiste={stift.an ? <Stiftleiste stift={stift} /> : fertig || (zeigen && !dran && n > 0) ? (
        <div className="shrink-0 border-t border-linie bg-grund px-3 pt-2.5 pb-[max(10px,calc(var(--unten)*0.9))]">
          {!fertig ? <Knopf art="haupt" className="w-full" onClick={spieleVor}>Antwort des Gegners</Knopf>
            : zeigen || patzer > 0 ? <Knopf art="haupt" className="w-full" onClick={() => neu(false)}>Aus dem Kopf spielen</Knopf>
              : naechste ? <Knopf art="haupt" className="w-full" onClick={() => gehe(`/lernen/eroeffnung/${k.id}/${linie + 1}`, { ersetzen: true, art: 'gleich' })}>Nächste Variante</Knopf>
                : <Knopf art="haupt" className="w-full" onClick={() => gehe('/lernen/eroeffnungen', { ersetzen: true, art: 'zurueck' })}>Zu den Eröffnungen</Knopf>}
        </div>
      ) : (
        <Werkzeugleiste name="Eröffnung">
          <Werkzeug icon={Undo2} text="Zug zurück" disabled={n <= (k.farbe === 'w' ? 0 : 1) || falsch?.aufBrett} onClick={() => { setFalsch(null); setN(Math.max(k.farbe === 'w' ? 0 : 1, n - 2)) }} />
          <Werkzeug icon={Eye} text="Zeigen" aktiv={hilfe} disabled={zeigen || hilfe || !dran} onClick={() => { setHilfe(true); setPatzer(patzer + 1) }} />
          <Werkzeug icon={Pencil} text="Zeichnen" onClick={() => stift.setzeAn(true)} />
          <Werkzeug icon={RotateCcw} text={zeigen ? 'Aus dem Kopf' : 'Mit Pfeilen'} onClick={() => neu(!zeigen)} />
        </Werkzeugleiste>
      )}
    />
  )
}
