import { useEffect, useState, type ReactNode } from 'react'
import { Chess, type Move } from 'chess.js'
import { BookOpen, CircleCheck, CircleX, Eye, Lightbulb, Pencil } from 'lucide-react'
import { Knopf } from '../bausteine/Bedienung'
import { BrettSeite, Kopf, Werkzeug, Werkzeugleiste } from '../bausteine/Rahmen'
import { Brett } from '../brett/Brett'
import { useStift } from '../brett/stift'
import { Stiftleiste } from '../brett/Stiftleiste'
import { spieleUci } from '../game/notation'
import { zielfelder } from '../game/rules'
import { LEKTIONEN, type Lektion } from '../lektionen/daten'
import { gehe, useOrt } from '../navigation'
import { warumUnerlaubt } from '../partie/regeln'
import { merkeAktivitaet } from '../speicher/aktivitaeten'
import { einstellung, setzeEinstellung, useEinstellung } from '../speicher/einstellungen'
import { spiele, spieleZug } from '../ton/ton'

const FALSCH_MS = 1000

export function LektionSeite() {
  const { teile: [, id] } = useOrt()
  const lektion = LEKTIONEN.find((l) => String(l.id) === id)
  useEffect(() => {
    if (!lektion) gehe('/lernen', { ersetzen: true })
  }, [lektion])
  return lektion ? <Ablauf key={lektion.id} l={lektion} /> : null
}

/** Erst lesen, dann die Aufgaben der Reihe nach. */
function Ablauf({ l }: { l: Lektion }) {
  const geloest = useEinstellung('lektionen')
  const [nr, setNr] = useState<number | null>(null)
  const naechste = LEKTIONEN[LEKTIONEN.indexOf(l) + 1]
  // Beim Wiederkommen geht es mit der ersten offenen Aufgabe weiter.
  const erste = Math.max(0, l.aufgaben.findIndex((_, i) => !geloest.includes(`${l.id}:${i}`)))
  const kopf = (
    <Kopf
      titel={l.titel}
      unter={nr === null || l.aufgaben.length === 1 ? `Lektion ${l.id} von ${LEKTIONEN.length}` : `Aufgabe ${nr + 1} von ${l.aufgaben.length}`}
      ziel="/lernen"
    />
  )
  if (nr === null) {
    const { fen, figur, felder = [], pfeile } = l.bild
    const markiert = figur ? [...felder, ...zielfelder(new Chess(fen), figur)] : felder
    return (
      <BrettSeite
        kopf={kopf}
        brett={<Brett fen={fen} pfeile={pfeile} markierungen={new Map(markiert.map((f) => [f, { farbe: 'var(--brett-tipp)', art: 'tipp' }]))} />}
        seite={(
          <section aria-label="Lektion" className="rollen min-h-0 flex-1 px-4 pt-4 pb-4 text-[16px] leading-[23px]">
            <p><b className="font-semibold text-weg">Auf dem Brett: </b>{l.bild.text}</p>
            {l.text.map((t) => <p key={t} className="mt-2.5">{t}</p>)}
          </section>
        )}
        leiste={(
          <div className="shrink-0 border-t border-linie bg-grund px-3 pt-2.5 pb-[max(10px,calc(var(--unten)*0.9))]">
            <Knopf art="haupt" className="w-full" onClick={() => setNr(erste)}>{erste > 0 ? 'Weiter üben' : 'Jetzt üben'}</Knopf>
          </div>
        )}
      />
    )
  }
  return (
    <Uebung
      key={nr}
      l={l}
      nr={nr}
      kopf={kopf}
      onLesen={() => setNr(null)}
      weiter={nr + 1 < l.aufgaben.length ? { text: 'Nächste Aufgabe', tue: () => setNr(nr + 1) }
        : naechste ? { text: 'Nächste Lektion', tue: () => gehe(`/lernen/${naechste.id}`, { ersetzen: true, art: 'gleich' }) }
          : { text: 'Zur Übersicht', tue: () => gehe('/lernen', { ersetzen: true, art: 'zurueck' }) }}
    />
  )
}

function Uebung({ l, nr, kopf, onLesen, weiter }: { l: Lektion; nr: number; kopf: ReactNode; onLesen: () => void; weiter: { text: string; tue: () => void } }) {
  const a = l.aufgaben[nr]
  const farbe = a.fen.split(' ')[1] === 'b' ? 'b' : 'w'
  const [zug, setZug] = useState<Move | null>(null)
  const [falsch, setFalsch] = useState<{ zug: Move; aufBrett: boolean } | null>(null)
  const [fehler, setFehler] = useState(0)
  const [tipp, setTipp] = useState(false)
  const [loesung, setLoesung] = useState(false)
  const [meldung, setMeldung] = useState<string | null>(null)

  useEffect(() => {
    if (!falsch?.aufBrett) return
    const t = setTimeout(() => setFalsch({ ...falsch, aufBrett: false }), FALSCH_MS)
    return () => clearTimeout(t)
  }, [falsch])

  function zieh(uci: string): boolean {
    const m = spieleUci(new Chess(a.fen), uci)
    if (!m) return false
    setMeldung(null)
    spieleZug(m)
    if (!a.loesungen.includes(uci)) {
      spiele('falsch', 130)
      setFalsch({ zug: m, aufBrett: true })
      setFehler(fehler + 1)
      return false
    }
    setFalsch(null)
    setZug(m)
    const kennung = `${l.id}:${nr}`
    const bisher = einstellung('lektionen')
    const jetzt = bisher.includes(kennung) ? bisher : [...bisher, kennung]
    if (jetzt !== bisher) setzeEinstellung('lektionen', jetzt)
    const alles = l.aufgaben.every((_, i) => jetzt.includes(`${l.id}:${i}`))
    spiele(alles ? 'geschafft' : 'richtig', 150)
    merkeAktivitaet({ typ: 'lektion', thema: l.kapitel, richtig: fehler === 0 && !loesung })
    return true
  }

  const aufBrett = falsch?.aufBrett ? falsch.zug : zug
  const bekannt = falsch ? a.falsch?.find((f) => f.zug === falsch.zug.lan) : undefined
  const ziel = a.loesungen[0]
  const fen = aufBrett?.after ?? a.fen
  const stift = useStift(fen)
  return (
    <BrettSeite
      kopf={kopf}
      brett={(
        <Brett
          fen={fen}
          unten={farbe}
          letzter={aufBrett}
          amZug={aufBrett ? null : farbe}
          onZug={(von, nach, um) => zieh(von + nach + (um ?? ''))}
          onUnerlaubt={(von, nach) => {
            spiele('unerlaubt')
            setMeldung(warumUnerlaubt(a.fen, von, nach))
          }}
          symbole={aufBrett ? [{ feld: aufBrett.to, art: zug ? 'richtig' : 'falsch' }] : []}
          pfeile={loesung && !aufBrett ? [{ von: ziel.slice(0, 2), nach: ziel.slice(2, 4), farbe: 'gruen' }] : []}
          stift={stift}
        />
      )}
      seite={(
        <section aria-label="Aufgabe" key={zug ? 'fertig' : 'offen'} className="rollen min-h-0 flex-1 px-4 pt-4 pb-4">
          <h2 className="text-[18px] leading-6 font-semibold">{a.anweisung}</h2>
          {zug ? (
            <div role="status" className="mt-3 flex gap-3">
              <CircleCheck aria-hidden="true" className="size-8 shrink-0 text-gut" strokeWidth={1.8} />
              <p className="text-[16px] leading-[22px]"><b className="font-semibold">Richtig. </b>{a.erklaerung}</p>
            </div>
          ) : (
            <>
              {falsch && (
                <div role="status" className="mt-3 flex gap-3">
                  <CircleX aria-hidden="true" className="size-8 shrink-0 text-schlecht" strokeWidth={1.8} />
                  <p className="text-[16px] leading-[22px]">{bekannt?.text ?? 'Der Zug ist erlaubt, löst die Aufgabe aber nicht. Versuch es noch einmal.'}</p>
                </div>
              )}
              {meldung && <p role="alert" className="mt-3 text-[16px] leading-[22px] text-schlecht">{meldung}</p>}
              {tipp && <p role="status" className="mt-3 rounded-[10px] bg-karte px-3 py-2.5 text-[16px] leading-[22px]"><b className="font-semibold text-weg">Tipp: </b>{a.hinweis}</p>}
              {loesung && <p role="status" className="mt-3 text-[16px] leading-[22px] text-leise">Der Pfeil zeigt die Lösung. Spiel den Zug selbst nach.</p>}
            </>
          )}
        </section>
      )}
      leiste={stift.an ? <Stiftleiste stift={stift} /> : zug ? (
        <div className="shrink-0 border-t border-linie bg-grund px-3 pt-2.5 pb-[max(10px,calc(var(--unten)*0.9))]">
          <Knopf art="haupt" className="w-full" onClick={weiter.tue}>{weiter.text}</Knopf>
        </div>
      ) : (
        <Werkzeugleiste name="Aufgabe">
          <Werkzeug icon={Lightbulb} text="Tipp" aktiv={tipp} disabled={tipp} onClick={() => setTipp(true)} />
          <Werkzeug icon={Eye} text="Lösung" aktiv={loesung} disabled={loesung} onClick={() => setLoesung(true)} />
          <Werkzeug icon={Pencil} text="Zeichnen" onClick={() => stift.setzeAn(true)} />
          <Werkzeug icon={BookOpen} text="Text lesen" onClick={onLesen} />
        </Werkzeugleiste>
      )}
    />
  )
}
