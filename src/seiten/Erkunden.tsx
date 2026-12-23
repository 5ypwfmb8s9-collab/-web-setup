import { useMemo, useState } from 'react'
import { Chess, type Color, type Move } from 'chess.js'
import { GraduationCap, Pencil, RefreshCw, RotateCcw, Swords } from 'lucide-react'
import { Randzug } from '../bausteine/LinienRaster'
import { Liste, Zeile } from '../bausteine/Liste'
import { BrettSeite, Kopf, Werkzeug, Werkzeugleiste } from '../bausteine/Rahmen'
import { Brett } from '../brett/Brett'
import { useStift } from '../brett/stift'
import { Stiftleiste } from '../brett/Stiftleiste'
import { Zugsymbol } from '../brett/Zugsymbol'
import type { SymbolArt } from '../coach/symbole'
import { grundZu } from '../eroeffnung/gruende'
import { ideeZu } from '../eroeffnung/ideen'
import { adresseZu } from '../eroeffnung/lernstand'
import { eintragDer, einzigGuter, fortsetzungen, idAus, lernSeite, ohneSchach, risiko, useVerzeichnis, type Eintrag, type Fortsetzung, type Verzeichnis, type Zeichen } from '../eroeffnung/verzeichnis'
import { sanDeutsch, zugInWorten } from '../game/notation'
import { gehe, merkeStand, useOrt } from '../navigation'
import { PartieAb } from '../partie/PartieAb'
import { warumUnerlaubt } from '../partie/regeln'
import { Zugleiste } from '../partie/Zugleiste'
import { spiele, spieleZug } from '../ton/ton'

/** '!' heißt: Alle anderen üblichen Züge sind schwach. */
type Marke = Exclude<Zeichen, ''> | '!'
const MARKEN: Record<Marke, { art: SymbolArt; wort: string }> = {
  '!': { art: 'bester', wort: 'Der beste Zug hier' },
  '?!': { art: 'ungenau', wort: 'Ungenau' },
  '?': { art: 'fehler', wort: 'Ein Fehler' },
  '??': { art: 'patzer', wort: 'Ein grober Fehler' },
}

/** Züge aus der Adresse. Passt einer nicht zur Stellung, endet die Folge davor. */
function zuegeAus(id: string): Move[] {
  const spiel = new Chess()
  const zuege: Move[] = []
  try {
    for (const san of id.split('_').filter(Boolean)) zuege.push(spiel.move(san))
  } catch { /* Von Hand geänderte Adresse. */ }
  return zuege
}

/** Von der Grundstellung aus: selbst ziehen und sehen, welche Eröffnung daraus wird und wie es meistens weitergeht. */
export function Erkunden() {
  const { teile: [, , id = '', seite] } = useOrt()
  const unten: Color = seite === 'b' || id === 'b' ? 'b' : 'w'
  const { verzeichnis, gestoert } = useVerzeichnis()
  const zuege = useMemo(() => zuegeAus(id === 'b' ? '' : id), [id])
  /** Geht über die gezeigte Stellung hinaus, wenn man zurückgeblättert hat. */
  const [linie, setLinie] = useState(zuege)
  const [meldung, setMeldung] = useState<string | null>(null)
  const [partieOffen, setPartieOffen] = useState(false)
  const passt = zuege.every((z, i) => linie[i]?.san === z.san)
  const alle = passt ? linie : zuege
  const n = zuege.length
  const zug = zuege[n - 1] ?? null
  const fen = zug?.after ?? new Chess().fen()
  const stift = useStift(fen)
  const hier = verzeichnis && eintragDer(verzeichnis, zuege)
  const weiter = useMemo(() => (verzeichnis ? moeglichkeiten(verzeichnis, zuege) : []), [verzeichnis, zuege])
  // Wie gut der letzte Zug war, steht bei der Stellung davor.
  const davor = zug && verzeichnis ? fortsetzungen(zug.before) : []
  const zeichen = zug && markeVon(davor, ohneSchach(zug.san))
  const besser = zeichen ? davor.find((f) => f.zeichen === '') : null
  const idee = hier && ideeZu(hier.e.name)

  function zeige(neu: Move[], farbe = unten) {
    setMeldung(null)
    merkeStand(`/lernen/erkunden${neu.length > 0 ? `/${idAus(neu.map((z) => z.san))}` : ''}${farbe === 'b' ? '/b' : ''}`)
  }
  function zieh(neu: Move) {
    spieleZug(neu)
    const folge = [...zuege, neu]
    if (alle[n]?.san !== neu.san) setLinie(folge)
    zeige(folge)
  }
  const am = n % 2 === 0 ? 'Weiß' : 'Schwarz'
  const ende = weiter.length === 0 ? new Chess(fen) : null
  return (
    <>
      <BrettSeite
        kopf={<Kopf titel={hier ? hier.e.familie : 'Grundstellung'} unter={hier ? hier.e.variante || `${hier.e.partien.toLocaleString('de-DE')} Partien` : 'Weiß beginnt'} ziel="/lernen/eroeffnungen" />}
        brett={(
          <Brett
            fen={fen}
            unten={unten}
            letzter={zug}
            amZug={n % 2 === 0 ? 'w' : 'b'}
            onZug={(von, nach, um) => {
              const neu = new Chess(fen).move({ from: von, to: nach, promotion: um })
              zieh(neu)
              return true
            }}
            onUnerlaubt={(von, nach) => { spiele('unerlaubt'); setMeldung(warumUnerlaubt(fen, von, nach)) }}
            symbole={zeichen && zug ? [{ feld: zug.to, art: MARKEN[zeichen].art }] : []}
            stift={stift}
          />
        )}
        unter={(
          <Zugleiste
            name="Züge"
            leer="Zieh auf dem Brett oder tippe unten auf einen Zug"
            zuege={alle.map((z) => ({ zug: z }))}
            gezeigt={n}
            onZeige={(neu) => { if (neu > n) spieleZug(alle[neu - 1]); else spiele('zug'); zeige(alle.slice(0, neu)) }}
          />
        )}
        seite={(
          <section aria-label="Eröffnung" className="rollen min-h-0 flex-1 px-4 pt-3 pb-4 text-[16px] leading-[22px]">
            {meldung && <p role="alert" className="mb-3 text-schlecht">{meldung}</p>}
            {zug && (
              <div role="status">
                <p><b className="font-semibold">{Math.floor((n - 1) / 2) + 1}{n % 2 === 1 ? '.' : '. …'} {sanDeutsch(zug.san)} </b>{grundZu(zuege, null)}</p>
                {zeichen && <p className="mt-1.5"><b className="font-semibold">{MARKEN[zeichen].wort}. </b>{zeichen === '!' ? 'Die anderen üblichen Züge sind deutlich schwächer.' : besser ? `Besser ist ${sanDeutsch(besser.san)}.` : 'Stockfish kennt hier einen deutlich besseren Zug.'}</p>}
              </div>
            )}
            {hier && idee && hier.nach === n && zug && <p className="mt-1.5"><b className="font-semibold text-weg">Die Idee: </b>{idee[zug.color]}</p>}
            {weiter.length > 0 ? (
              <>
                <h2 className={`${zug ? 'mt-4' : ''} mb-1 text-[17px] leading-[22px] font-semibold`}>{zug ? `So geht es für ${am} meistens weiter` : 'Die häufigsten ersten Züge'}</h2>
                <Liste>
                  {weiter.map((w) => (
                    <Zeile
                      key={w.zug.san}
                      feld={<Randzug san={w.zug.san} farbe={w.zug.color} />}
                      titel={w.name ?? zugInWorten(w.zug)}
                      text={w.grund}
                      wert={(
                        <span className="flex items-center gap-1.5">
                          {w.zeichen && <Zugsymbol art={MARKEN[w.zeichen].art} className="size-5" />}
                          <span aria-label={`in ${w.anteil} Prozent der Partien gespielt`}>{w.anteil < 1 ? '< 1' : w.anteil} %</span>
                        </span>
                      )}
                      pfeil={false}
                      onClick={() => zieh(w.zug)}
                    />
                  ))}
                </Liste>
              </>
            ) : (
              <p className="mt-3 text-leise">
                {!verzeichnis ? (gestoert ? 'Die Eröffnungen ließen sich nicht laden. Prüf deine Verbindung.' : 'Eröffnungen werden geladen …')
                  : ende?.isCheckmate() ? 'Schachmatt. Hier ist die Partie zu Ende.'
                    : ende?.isGameOver() ? 'Remis. Hier ist die Partie zu Ende.'
                      : 'So weit kamen zu wenige Partien. Du kannst selbst weiterziehen oder von hier aus gegen Stockfish spielen.'}
              </p>
            )}
            {hier && idee && (
              <div className="mt-5 border-t border-linie pt-3">
                <h2 className="text-[17px] leading-[22px] font-semibold">{hier.e.name}</h2>
                <p className="mt-1.5"><b className="font-semibold">Weiß: </b>{idee.w}</p>
                <p className="mt-1.5"><b className="font-semibold">Schwarz: </b>{idee.b}</p>
                {hier.nach === n && risiko(hier.e, unten) && <p className="mt-1.5"><b className="font-semibold">Gut zu wissen: </b>{risiko(hier.e, unten)}</p>}
              </div>
            )}
            {verzeichnis && <p className="mt-5 text-[14px] leading-[19px] text-leise">Gezählt in {verzeichnis.partien.toLocaleString('de-DE')} Partien aus der offenen Lichess-Datenbank. Stockfish hat markiert, was schwach ist. Den Stern bekommt ein Zug, wenn alle anderen üblichen schwach sind.</p>}
          </section>
        )}
        leiste={stift.an ? <Stiftleiste stift={stift} /> : (
          <Werkzeugleiste name="Erkunden">
            <Werkzeug icon={RotateCcw} text="Von vorn" disabled={n === 0} onClick={() => { spiele('zug'); zeige([]) }} />
            <Werkzeug icon={RefreshCw} text="Drehen" onClick={() => zeige(zuege, unten === 'w' ? 'b' : 'w')} />
            <Werkzeug icon={Pencil} text="Zeichnen" onClick={() => stift.setzeAn(true)} />
            <Werkzeug icon={GraduationCap} text="Üben" disabled={!hier} onClick={() => { if (hier) gehe(adresseZu(hier.e, unten === 'b' ? 'b' : lernSeite(hier.e))) }} />
            <Werkzeug icon={Swords} text="Spielen" disabled={ende?.isGameOver()} onClick={() => setPartieOffen(true)} />
          </Werkzeugleiste>
        )}
      />
      <PartieAb offen={partieOffen} onZu={() => setPartieOffen(false)} zuege={zuege} farbe={unten} onFarbe={(f) => zeige(zuege, f)} />
    </>
  )
}

interface Moeglichkeit {
  zug: Move
  /** Name der Eröffnung, die mit diesem Zug entsteht. */
  name: string | null
  grund: string
  anteil: number
  zeichen: Marke | null
}

const markeVon = (zuege: Fortsetzung[], san: string): Marke | null => (einzigGuter(zuege) === san ? '!' : zuege.find((z) => z.san === san)?.zeichen || null)

/** Die üblichen Züge mit dem Namen, der daraus wird, und ihrem Grund. */
function moeglichkeiten(v: Verzeichnis, zuege: Move[]): Moeglichkeit[] {
  const fen = zuege.at(-1)?.after ?? new Chess().fen()
  const hier = eintragDer(v, zuege)?.e
  const alle = fortsetzungen(fen)
  return alle.map((f) => {
    const zug = new Chess(fen).move(f.san)
    const e = eintragDer(v, [zug])?.e
    return { zug, name: e ? kurzName(e, hier) : null, grund: grundZu([...zuege, zug], null), anteil: f.anteil, zeichen: markeVon(alle, f.san) }
  })
}

/** Was die Kopfzeile schon sagt, muss die Liste nicht wiederholen. */
function kurzName(e: Eintrag, hier: Eintrag | undefined): string {
  if (!hier || e.familie !== hier.familie || !e.variante) return e.name
  const schon = hier.variante.split(', ')
  const teile = e.variante.split(', ')
  const gleich = teile.findIndex((t, i) => t !== schon[i])
  return teile.slice(gleich < 0 ? teile.length - 1 : gleich).join(', ')
}
