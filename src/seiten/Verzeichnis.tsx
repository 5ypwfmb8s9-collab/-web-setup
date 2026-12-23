import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Chess } from 'chess.js'
import { Check, Compass, Target } from 'lucide-react'
import { Segmente, Suchfeld } from '../bausteine/Bedienung'
import { Randzug } from '../bausteine/LinienRaster'
import { Liste, Ueberschrift, Zeile } from '../bausteine/Liste'
import { Unterseite } from '../bausteine/Rahmen'
import { MiniBrett } from '../brett/MiniBrett'
import { ideeZu } from '../eroeffnung/ideen'
import { adresseZu, ausVerzeichnis } from '../eroeffnung/lernstand'
import { istRiskant, seiteVon, suche, useVerzeichnis, type Eintrag, type Familie } from '../eroeffnung/verzeichnis'
import { zugfolge } from '../game/notation'
import { gehe, useOrt } from '../navigation'
import { useEinstellung } from '../speicher/einstellungen'
import { Laden } from './EroeffnungUeben'

/** Mehr Treffer auf einmal helfen nicht beim Suchen. */
const TREFFER_MAX = 60
/** Ab so vielen Untervarianten bekommt eine Variante ihren eigenen Abschnitt. */
const EIGENER_ABSCHNITT = 2

type Anfang = 'e4' | 'd4' | 'rest'
let gemerkt: { anfang: Anfang; text: string } = { anfang: 'e4', text: '' }

const anfangVon = (f: Familie): Anfang => (f.haupt.zuege[0] === 'e4' || f.haupt.zuege[0] === 'd4' ? f.haupt.zuege[0] : 'rest')

export function VerzeichnisSeite() {
  const { teile: [, , kurz] } = useOrt()
  const { verzeichnis, gestoert } = useVerzeichnis()
  const familie = verzeichnis?.familien.find((f) => f.kurz === kurz)
  const fehlt = verzeichnis !== null && kurz !== undefined && !familie
  useEffect(() => {
    if (fehlt) gehe('/lernen/verzeichnis', { ersetzen: true })
  }, [fehlt])
  if (!verzeichnis || fehlt) return <Laden titel="Alle Eröffnungen" gestoert={gestoert} ziel="/lernen/eroeffnungen" />
  return familie ? <FamilieSeite f={familie} /> : <Familien familien={verzeichnis.familien} />
}

function Familien({ familien }: { familien: Familie[] }) {
  const gelernt = ausVerzeichnis(useEinstellung('eroeffnungen'))
  const [{ anfang, text }, setWahl] = useState(gemerkt)
  const waehle = (neu: Partial<typeof gemerkt>) => {
    gemerkt = { ...gemerkt, ...neu }
    setWahl(gemerkt)
  }
  return (
    <Unterseite titel="Alle Eröffnungen" ziel="/lernen/eroeffnungen">
      <Suchfeld name="Eröffnung suchen" platzhalter="Name oder Züge, z. B. e4 c5" wert={text} onChange={(neu) => waehle({ text: neu })} />
      {text.trim() ? <Treffer text={text} /> : (
        <>
          <div className="mt-4"><Segmente name="Erster Zug" wert={anfang} onChange={(neu) => waehle({ anfang: neu })} wahl={[{ wert: 'e4', text: '1. e4' }, { wert: 'd4', text: '1. d4' }, { wert: 'rest', text: 'Andere' }]} /></div>
          <p className="mt-3 mb-1 text-[15px] leading-5 text-leise">Was am häufigsten gespielt wird, steht oben.</p>
          <Liste>
            {familien.filter((f) => anfangVon(f) === anfang).map((f) => {
              const n = f.eintraege.filter((e) => gelernt.has(e.id)).length
              return (
                <Zeile
                  key={f.kurz}
                  feld={<Zugfeld e={f.haupt} gelernt={n === f.eintraege.length} />}
                  titel={f.name}
                  text={zugfolge(f.haupt.zuege.slice(0, f.haupt.laenge))}
                  wert={<span aria-label={`${n} von ${f.eintraege.length} gelernt`}>{n > 0 ? `${n}/` : ''}{f.eintraege.length}</span>}
                  zu={f.eintraege.length === 1 ? adresseZu(f.haupt) : `/lernen/verzeichnis/${f.kurz}`}
                />
              )
            })}
          </Liste>
        </>
      )}
    </Unterseite>
  )
}

export function Zugfeld({ e, gelernt }: { e: Eintrag; gelernt: boolean }) {
  return gelernt ? <Check className="size-7" strokeWidth={2.6} /> : <Randzug san={e.zuege[e.laenge - 1]} farbe={seiteVon(e)} />
}

/** Eine Eröffnung mit allen Varianten. Varianten mit eigenen Untervarianten bekommen einen Abschnitt. */
function FamilieSeite({ f }: { f: Familie }) {
  const gelernt = ausVerzeichnis(useEinstellung('eroeffnungen'))
  const fen = useMemo(() => {
    const spiel = new Chess()
    let letzter = null
    for (const san of f.haupt.zuege.slice(0, f.haupt.laenge)) letzter = spiel.move(san)
    return { fen: spiel.fen(), letzter }
  }, [f])
  const idee = ideeZu(f.name)
  const gruppen = new Map<string, Eintrag[]>()
  for (const e of f.eintraege) {
    const erste = e.variante.split(', ')[0]
    gruppen.set(erste, [...(gruppen.get(erste) ?? []), e])
  }
  const einzeln = [...gruppen.values()].filter((g) => g.length <= EIGENER_ABSCHNITT).flat().toSorted((a, b) => b.partien - a.partien)
  const abschnitte = [...gruppen].filter(([, g]) => g.length > EIGENER_ABSCHNITT)
  const zeile = (e: Eintrag, titel: string) => (
    <Zeile
      key={e.id}
      feld={<Zugfeld e={e} gelernt={gelernt.has(e.id)} />}
      titel={titel}
      text={zugfolge(e.zuege.slice(0, e.laenge))}
      wert={istRiskant(e) ? 'riskant' : undefined}
      zu={adresseZu(e)}
    />
  )
  return (
    <Unterseite titel={f.name} ziel="/lernen/verzeichnis">
      <div className="-mx-4 flex items-stretch bg-karte breit:mx-0">
        <MiniBrett fen={fen.fen} letzter={fen.letzter} unten={seiteVon(f.haupt)} className="w-[42%] max-w-[230px] shrink-0 self-start" />
        <div className="min-w-0 flex-1 p-3.5 text-[15px] leading-[19px]">
          {idee && (
            <>
              <p><b className="font-semibold">Weiß: </b><span className="text-leise">{idee.w}</span></p>
              <p className="mt-1.5"><b className="font-semibold">Schwarz: </b><span className="text-leise">{idee.b}</span></p>
            </>
          )}
        </div>
      </div>
      <Liste className="mt-3">
        <Zeile icon={Compass} titel="Von hier aus erkunden" text="Alle üblichen Züge auf dem Brett" zu={`/lernen/erkunden/${f.haupt.id}`} />
        <Zeile icon={Target} titel="Taktik aus dieser Eröffnung" text="Aufgaben aus Partien, die so begonnen haben" zu={`/aufgaben/e/${f.kurz}`} />
        {einzeln.map((e) => zeile(e, e.variante || (f.eintraege.length > 1 ? 'Die Grundzüge' : f.name)))}
      </Liste>
      {abschnitte.map(([name, liste]) => (
        <section key={name}>
          <Ueberschrift neben={<span className="text-[15.5px] text-leise tabular-nums">{liste.length}</span>}>{name}</Ueberschrift>
          <Liste>{liste.map((e) => zeile(e, e.variante.slice(name.length + 2) || 'Die Grundzüge'))}</Liste>
        </section>
      ))}
    </Unterseite>
  )
}

/** Was die Suche findet: erst die Kurse, dann alle Eröffnungen. */
export function Treffer({ text, kurse = [] }: { text: string; kurse?: ReactNode[] }) {
  const { verzeichnis, gestoert } = useVerzeichnis()
  const gelernt = ausVerzeichnis(useEinstellung('eroeffnungen'))
  const treffer = useMemo(() => (verzeichnis ? suche(verzeichnis, text) : []), [verzeichnis, text])
  const anzahl = treffer.length + kurse.length
  return (
    <div>
      <p role="status" className="mt-4 mb-1 text-[15px] leading-5 text-leise">
        {!verzeichnis ? (gestoert ? 'Die Eröffnungen ließen sich nicht laden. Prüf deine Verbindung.' : 'Eröffnungen werden geladen …')
          : anzahl === 0 ? 'Nichts gefunden. Such nach einem Teil des Namens wie „drachen“ oder nach Zügen wie „e4 c5 Sf3“.'
            : treffer.length > TREFFER_MAX ? `${anzahl} Treffer, die ersten ${TREFFER_MAX} stehen hier.` : anzahl === 1 ? '1 Treffer' : `${anzahl} Treffer`}
      </p>
      {kurse.length > 0 && <Liste>{kurse}</Liste>}
      {treffer.length > 0 && (
        <>
          {kurse.length > 0 && <Ueberschrift>Alle Eröffnungen</Ueberschrift>}
          <Liste>
            {treffer.slice(0, TREFFER_MAX).map((e) => (
              <Zeile key={e.id} feld={<Zugfeld e={e} gelernt={gelernt.has(e.id)} />} titel={e.variante || e.familie} text={`${e.variante ? `${e.familie}: ` : ''}${zugfolge(e.zuege.slice(0, e.laenge))}`} zu={adresseZu(e)} />
            ))}
          </Liste>
        </>
      )}
    </div>
  )
}
