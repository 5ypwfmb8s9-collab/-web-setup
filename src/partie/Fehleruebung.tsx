// Übung zu einem eigenen Fehler, nach der Analyse und in der persönlichen Übung.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Chess, type Color, type Move } from 'chess.js'
import { ArrowLeft, CircleCheck, CircleX, Eye, Lightbulb, Pencil } from 'lucide-react'
import { Knopf } from '../bausteine/Bedienung'
import { Denkpunkte } from '../bausteine/Denkpunkte'
import { BrettSeite, Kopf, Werkzeug, Werkzeugleiste } from '../bausteine/Rahmen'
import { Brett } from '../brett/Brett'
import { useStift } from '../brett/stift'
import { Stiftleiste } from '../brett/Stiftleiste'
import { SCHLECHT, type Zugurteil } from '../coach/einstufung'
import type { Niveau } from '../coach/niveau'
import { textZumZug } from '../coach/texte'
import { tipps, type Tipp } from '../coach/tipp'
import { sanDeutsch, spieleUci, uciVon } from '../game/notation'
import type { zugAuftrag } from '../ki/auftrag'
import { KiFuss } from '../ki/KiFuss'
import { useKiText } from '../ki/useKiText'
import { bereiteVor, beurteileVersuch, verwerfeVorbereitung } from '../taktik/widerlegung'
import { spiele, spieleZug } from '../ton/ton'
import { warumUnerlaubt } from './regeln'

/** Stellung vor dem eigenen Fehler: Es zählt jeder Zug, der laut Stockfish gut genug ist. */
export function Fehleruebung({ z, davor, kiAuftrag, niveau, nummer, ende, onZurueck, onWeiter, onErgebnis }: {
  z: Zugurteil & { fen: string; uci: string; san: string; farbe: Color }
  davor: Move | null
  /** Auftrag für die Erklärung von Claude, falls es sie gibt. */
  kiAuftrag?: () => ReturnType<typeof zugAuftrag>
  niveau: Niveau
  nummer: string
  /** Beschriftung des Knopfs nach der letzten Übung. */
  ende: string
  onZurueck: () => void
  onWeiter: (() => void) | null
  /** Einmal je Übung: ohne Hilfe beim ersten Versuch gelöst? */
  onErgebnis?: (sauber: boolean) => void
}) {
  const gemeldet = useRef(false)
  const melde = (sauber: boolean) => {
    if (gemeldet.current) return
    gemeldet.current = true
    onErgebnis?.(sauber)
  }
  const [versuch, setVersuch] = useState<{ zug: Move; ausgang: 'prueft' | 'gut' | 'schlecht' | 'ungeprueft' } | null>(null)
  const [aufBrett, setAufBrett] = useState<Move | null>(null)
  const [gruende, setGruende] = useState<string[]>([])
  const [tipp, setTipp] = useState(0)
  const [loesung, setLoesung] = useState(false)
  const [meldung, setMeldung] = useState<string | null>(null)
  useEffect(() => {
    void bereiteVor(z.fen)
    return verwerfeVorbereitung
  }, [z.fen])
  useEffect(() => {
    if (versuch?.ausgang !== 'schlecht' && versuch?.ausgang !== 'ungeprueft') return
    const t = setTimeout(() => setAufBrett(null), 900)
    return () => clearTimeout(t)
  }, [versuch])
  const liste: Tipp[] = useMemo(() => (z.bestzug ? tipps(z.fen, { bestzug: z.bestzug, tiefe: 0, varianten: [{ tiefe: 0, pv: z.besteFolge, ...(z.mattVorher && z.mattVorher > 0 ? { matt: z.mattVorher } : { cp: 0 }) }] }, davor) : []), [z, davor])
  const aktiv = tipp > 0 ? liste[tipp - 1] : undefined
  const gut = versuch?.ausgang === 'gut'
  const eigenerText = useMemo(() => textZumZug(z.fen, z.uci, z, { vorzug: davor, niveau }), [z, davor, niveau])
  // Erst nach der Lösung, sonst verrät der Text den Zug.
  const [auftrag, setAuftrag] = useState<ReturnType<typeof zugAuftrag>>(null)
  const ki = useKiText(auftrag, true)

  function geloest(zug: Move) {
    setVersuch({ zug, ausgang: 'gut' })
    setAuftrag(kiAuftrag?.() ?? null)
    melde(tipp === 0 && !loesung)
  }

  async function pruefe(zug: Move) {
    setMeldung(null)
    setAufBrett(zug)
    spieleZug(zug)
    const uci = uciVon(zug)
    if (uci === z.bestzug || zug.san.endsWith('#')) {
      geloest(zug)
      setGruende(['Das ist der beste Zug.'])
      spiele('geschafft', 170)
      return
    }
    if (uci === z.uci) {
      setVersuch({ zug, ausgang: 'schlecht' })
      melde(false)
      setGruende(['Genau diesen Zug hast du in der Partie gespielt. Such einen anderen.'])
      spiele('falsch', 130)
      return
    }
    setVersuch({ zug, ausgang: 'prueft' })
    const u = await beurteileVersuch(z.fen, zug)
    if (!u) {
      // Ohne Antwort von Stockfish ist der Versuch nicht falsch.
      setVersuch({ zug, ausgang: 'ungeprueft' })
      setGruende([`Stockfish konnte ${sanDeutsch(zug.san)} gerade nicht prüfen. Versuch es noch einmal.`])
      return
    }
    if (SCHLECHT.includes(u.bewertung)) {
      setVersuch({ zug, ausgang: 'schlecht' })
      melde(false)
      setGruende(textZumZug(z.fen, uci, u, { vorzug: davor, niveau }).warum)
      spiele('falsch', 130)
      return
    }
    geloest(zug)
    setGruende([`Auch gut. Stockfish hätte ${z.bestzug ? sanDeutsch(spieleUci(new Chess(z.fen), z.bestzug)?.san ?? '') : 'anders'} gespielt.`])
    spiele('geschafft', 170)
  }

  const ziel = z.bestzug ?? ''
  const fen = aufBrett?.after ?? z.fen
  const stift = useStift(fen)
  return (
    <BrettSeite
      kopf={<Kopf titel="Finde den besseren Zug" unter={nummer} ziel="/" onZurueck={onZurueck} />}
      brett={(
        <Brett
          fen={fen}
          unten={z.farbe}
          letzter={aufBrett ?? davor ?? null}
          amZug={aufBrett ? null : z.farbe}
          onZug={(von, nach, um) => {
            const zug = spieleUci(new Chess(z.fen), von + nach + (um ?? ''))
            if (!zug) return false
            void pruefe(zug)
            return true
          }}
          onUnerlaubt={(von, nach) => { spiele('unerlaubt'); setMeldung(warumUnerlaubt(z.fen, von, nach)) }}
          symbole={aufBrett && (gut || versuch?.ausgang === 'schlecht') ? [{ feld: aufBrett.to, art: gut ? 'richtig' : 'falsch' }] : []}
          pfeile={aufBrett ? [] : loesung ? [{ von: ziel.slice(0, 2), nach: ziel.slice(2, 4), farbe: 'gruen' }] : aktiv?.pfeil ? [aktiv.pfeil] : []}
          markierungen={!aufBrett && aktiv?.feld ? new Map([[aktiv.feld, { farbe: 'var(--brett-tipp)', art: 'tipp' }]]) : undefined}
          stift={stift}
        />
      )}
      seite={(
        <section aria-label="Übung" key={gut ? 'gut' : 'offen'} className="rollen min-h-0 flex-1 px-4 pt-4 pb-4 text-[16px] leading-[22px]">
          <p>In der Partie kam hier <b className="font-semibold">{sanDeutsch(z.san)}</b>. Das war {{ patzer: 'ein Patzer', fehler: 'ein Fehler', verpasst: 'eine verpasste Chance', ungenau: 'ungenau' }[z.bewertung as 'patzer' | 'fehler' | 'verpasst' | 'ungenau']}. Was ist besser?</p>
          {versuch && (
            <div role="status" className={`mt-3 flex gap-3 ${versuch.ausgang === 'prueft' ? 'erst-nach-warten' : ''}`}>
              {versuch.ausgang === 'prueft' && <span className="flex size-8 shrink-0 items-center justify-center"><Denkpunkte /></span>}
              {gut && <CircleCheck aria-hidden="true" className="size-8 shrink-0 text-gut" strokeWidth={1.8} />}
              {versuch.ausgang === 'schlecht' && <CircleX aria-hidden="true" className="size-8 shrink-0 text-schlecht" strokeWidth={1.8} />}
              <div className="flex flex-col gap-1">{versuch.ausgang === 'prueft' ? <p>Stockfish prüft {sanDeutsch(versuch.zug.san)}.</p> : gruende.map((g) => <p key={g}>{g}</p>)}</div>
            </div>
          )}
          {gut && (
            <div className="mt-3 flex flex-col gap-3 border-t border-linie pt-3">
              {eigenerText.besser && <p key={ki.text?.besser ? 'ki' : 'app'} className={ki.text?.besser ? 'ki-text' : ''}><b className="font-semibold">Warum {sanDeutsch(eigenerText.besser.san)} besser ist: </b>{ki.text?.besser ?? eigenerText.besser.text}</p>}
              <p key={ki.text?.urteil ? 'ki2' : 'app2'} className={ki.text?.urteil ? 'ki-text' : ''}><b className="font-semibold">Was an {sanDeutsch(z.san)} falsch war: </b>{ki.text?.urteil ?? eigenerText.warum.join(' ')}</p>
              {ki.text?.merksatz && <p className="ki-text"><b className="font-semibold text-weg">Merke dir: </b>{ki.text.merksatz}</p>}
              {ki.phase !== 'aus' && <div className="-mt-3"><KiFuss stand={ki} /></div>}
            </div>
          )}
          {meldung && <p role="alert" className="mt-3 text-schlecht">{meldung}</p>}
          {!gut && aktiv && <p role="status" className="mt-3 rounded-[10px] bg-karte px-3 py-2.5"><b className="font-semibold text-weg">Tipp {tipp} von 3: </b>{aktiv.text}</p>}
          {!gut && loesung && <p role="status" className="mt-3 text-leise">Der Pfeil zeigt den besten Zug. Spiel ihn selbst nach.</p>}
        </section>
      )}
      leiste={stift.an ? <Stiftleiste stift={stift} /> : gut ? (
        <div className="shrink-0 border-t border-linie bg-grund px-3 pt-2.5 pb-[max(10px,calc(var(--unten)*0.9))]">
          <Knopf art="haupt" className="w-full" onClick={onWeiter ?? onZurueck}>{onWeiter ? 'Nächster Fehler' : ende}</Knopf>
        </div>
      ) : (
        <Werkzeugleiste name="Übung">
          <Werkzeug icon={Lightbulb} text={tipp > 0 && tipp < 3 ? 'Mehr Tipp' : 'Tipp'} aktiv={tipp > 0} disabled={tipp >= 3 || aufBrett !== null} onClick={() => setTipp(tipp + 1)} />
          <Werkzeug icon={Eye} text="Lösung" aktiv={loesung} disabled={loesung || aufBrett !== null} onClick={() => setLoesung(true)} />
          <Werkzeug icon={Pencil} text="Zeichnen" onClick={() => stift.setzeAn(true)} />
          <Werkzeug icon={ArrowLeft} text="Beenden" onClick={onZurueck} />
        </Werkzeugleiste>
      )}
    />
  )
}
