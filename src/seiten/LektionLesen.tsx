import { useMemo, useState, type ReactNode } from 'react'
import { Chess, type Move, type Square } from 'chess.js'
import { ChevronLeft } from 'lucide-react'
import { spieleNach, loesungen } from '../aufbau/aufgabe'
import { FRAGEN, denkfolge, type Antwort } from '../aufbau/denkfolge'
import { Knopf } from '../bausteine/Bedienung'
import { Fragenliste } from '../bausteine/Fragenliste'
import { BrettSeite } from '../bausteine/Rahmen'
import { Brett, type Pfeil } from '../brett/Brett'
import { zielfelder } from '../game/rules'
import type { Lektion, Weg } from '../lektionen/daten'

interface Bild {
  titel: string
  text: string
  fen: string
  letzter: Move | null
  felder: Square[]
  pfeile: Pfeil[]
}

/** Die Partie als Bilder, dazu die fünf Fragen in der Stellung vor dem letzten Zug. */
function ausWeg(w: Weg): { bilder: Bild[]; fen: string; davor: Move; fragen: (Antwort & { titel: string })[] } {
  let fen = w.fen
  let zuege: Move[] = []
  const bilder: Bild[] = [{ titel: w.titel, text: w.text, fen, letzter: null, felder: [], pfeile: [] }]
  for (const s of w.schritte) {
    const neu = spieleNach(fen, s.zuege)
    zuege = [...zuege, ...neu]
    fen = neu.at(-1)!.after
    bilder.push({ titel: s.titel, text: s.text, fen, letzter: neu.at(-1)!, felder: s.felder ?? [], pfeile: s.pfeile ?? [] })
  }
  const letzter = zuege.at(-1)!
  const l = loesungen(letzter.before, [{ uci: letzter.from + letzter.to, gewinn: w.gewinn, folge: [w.antwort] }])[0]
  return { bilder, fen: letzter.before, davor: zuege.at(-2)!, fragen: denkfolge(letzter.before, l, [], w.antwort).map((a, i) => ({ ...a, titel: FRAGEN[i] })) }
}

/** Der Leseteil einer Lektion. Hat sie eine echte Partie, kommt die zuerst, dann die fünf Fragen, dann das Bild mit dem Text. */
export function LektionLesen({ l, kopf, geuebt, onUeben }: { l: Lektion; kopf: ReactNode; geuebt: boolean; onUeben: () => void }) {
  const weg = useMemo(() => (l.weg ? ausWeg(l.weg) : null), [l])
  const anzahl = weg ? weg.bilder.length + 2 : 1
  // Wer schon geübt hat, will nur nachlesen.
  const [seite, setSeite] = useState(geuebt ? anzahl - 1 : 0)
  const [frage, setFrage] = useState(0)
  const bild = weg?.bilder[seite]
  const fragen = weg && seite === weg.bilder.length ? weg : null
  const letzte = seite === anzahl - 1

  const markiere = (felder: string[], art: 'tipp' | 'ziel') => new Map(felder.map((f) => [f, { farbe: `var(--brett-${art})`, art }]))
  const brett = bild ? <Brett fen={bild.fen} letzter={bild.letzter} pfeile={bild.pfeile} markierungen={markiere(bild.felder, 'ziel')} />
    : fragen ? <Brett fen={fragen.fen} letzter={fragen.davor} pfeile={fragen.fragen[frage].pfeile} markierungen={markiere(fragen.fragen[frage].felder, 'ziel')} />
      : <Brett fen={l.bild.fen} pfeile={l.bild.pfeile} markierungen={markiere([...(l.bild.felder ?? []), ...(l.bild.figur ? zielfelder(new Chess(l.bild.fen), l.bild.figur) : [])], 'tipp')} />

  return (
    <BrettSeite
      kopf={kopf}
      brett={brett}
      seite={(
        <section key={bild ? 'weg' : fragen ? 'fragen' : 'text'} aria-label="Lektion" className="rollen min-h-0 flex-1 px-4 pt-4 pb-4 text-[16px] leading-[23px]">
          {bild ? (
            <div aria-live="polite">
              <h2 className="text-[18px] leading-6 font-semibold">{bild.titel}</h2>
              <p className="mt-1">{bild.text}</p>
            </div>
          ) : fragen ? (
            <>
              <h2 className="text-[18px] leading-6 font-semibold">Fünf Fragen vor dem letzten Zug</h2>
              <div className="-mx-2.5 mt-1.5"><Fragenliste fragen={fragen.fragen} gezeigt={frage} onWahl={setFrage} /></div>
            </>
          ) : (
            <>
              <p><b className="font-semibold text-weg">Auf dem Brett: </b>{l.bild.text}</p>
              {l.text.map((t) => <p key={t} className="mt-2.5">{t}</p>)}
            </>
          )}
        </section>
      )}
      leiste={(
        <div className="shrink-0 border-t border-linie bg-grund px-3 pt-2.5 pb-[max(10px,calc(var(--unten)*0.9))]">
          {anzahl > 1 && (
            <div role="img" aria-label={`Seite ${seite + 1} von ${anzahl}`} className="mb-2.5 flex gap-1">
              {Array.from({ length: anzahl }, (_, i) => <span key={i} className={`h-1 flex-1 rounded-full transition-colors ${i <= seite ? 'bg-weg' : 'bg-karte-hoch'}`} />)}
            </div>
          )}
          <div className="flex gap-2">
            {seite > 0 && <Knopf aria-label="Vorige Seite" onClick={() => setSeite(seite - 1)}><ChevronLeft aria-hidden="true" className="size-6" /></Knopf>}
            <Knopf art="haupt" className="flex-1" onClick={() => (letzte ? onUeben() : setSeite(seite + 1))}>{!letzte ? 'Weiter' : geuebt ? 'Weiter üben' : 'Jetzt üben'}</Knopf>
          </div>
        </div>
      )}
    />
  )
}
