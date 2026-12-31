import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Chess, type Move } from 'chess.js'
import { ChevronDown, ChevronLeft, ChevronRight, CircleCheck, Eye, History, ListChecks, Route, type LucideIcon } from 'lucide-react'
import { gegnerName, laesstSichAbwehren, uciIn, type Aufbauaufgabe, type Loesung } from '../aufbau/aufgabe'
import { mattplaene } from '../aufbau/bild'
import { fundText, type EigenerAufbau } from '../aufbau/eigene'
import { rueckblick, type Blick } from '../aufbau/rueckblick'
import { AUFBAUTEN, LERNZIEL, MERKSAETZE, lernziel, type Lernziel } from '../aufbau/uebung'
import { warumScheitert } from '../aufbau/wirkung'
import { Segmente } from '../bausteine/Bedienung'
import { Fragenliste } from '../bausteine/Fragenliste'
import { spieleUci, zugInWorten } from '../game/notation'
import { Tipphaptik } from '../haptik/Tipphaptik'

/** Was gerade auf dem Brett steht, wenn man nach der Aufgabe etwas antippt. */
export interface Ansicht extends Blick {
  name: string
}

const GEZEIGT: Record<Lernziel, string> = {
  aufstellen: 'So stellst du die Figur auf.',
  drohen: 'So entsteht die Mattdrohung.',
  erzwingen: 'So erzwingst du das Matt.',
  warten: 'Hier musst du noch warten.',
}

interface Props {
  a: Aufbauaufgabe
  /** Die Züge bis zur Aufgabe, zuletzt der des Gegners. */
  vor: Move[]
  /** Meine Aufbauzüge und die Antworten darauf. */
  verlauf: Move[]
  gespielt: Loesung | null
  aufgedeckt: boolean
  fehler: number
  hilfe: boolean
  /** Woran es noch fehlt, wenn noch kein Matt droht. */
  schluss: string | null
  eigene: EigenerAufbau | null
  ansicht: Ansicht | null
  onAnsicht: (a: Ansicht) => void
}

/** Nach der Aufgabe: was sich verändert hat, wie der Angriff entstand und die fünf Fragen mit ihren Antworten. */
export function AufbauFertig({ a, vor, verlauf, gespielt, aufgedeckt, fehler, hilfe, schluss, eigene, ansicht, onAnsicht }: Props) {
  const ich = verlauf[0].color
  const letzter = verlauf.findLast((z) => z.color === ich)!
  const plan = useMemo(() => (gespielt ? (mattplaene(letzter.after, ich)[0] ?? null) : null), [gespielt, letzter, ich])
  const r = useMemo(() => rueckblick(a, vor, verlauf, gespielt, plan), [a, vor, verlauf, gespielt, plan])
  const damals = useMemo(() => (eigene ? damaligerZug(eigene, vor.at(-1)!) : null), [eigene, vor])
  const [offen, setOffen] = useState<'weg' | 'fragen' | null>(null)
  const zeige = (name: string, b: Blick) => onAnsicht({ name, ...b })

  // Zuerst steht da, was der eigene Zug gebracht hat.
  useEffect(() => {
    if (r.vergleich) onAnsicht({ name: 'vergleich1', ...r.vergleich[1] })
  }, [r, onAnsicht])

  const ziel = lernziel(a, letzter)
  const sauber = fehler === 0 && !hilfe && !aufgedeckt
  const erzwungen = plan !== null && !laesstSichAbwehren(letzter.after, plan)
  const paar = plan?.paar ?? a.paar
  const schritt = ansicht?.name.startsWith('weg') ? Number(ansicht.name.slice(3)) : 0
  const klappe = (was: 'weg' | 'fragen', erster: Blick) => {
    setOffen(offen === was ? null : was)
    if (offen !== was) zeige(`${was}0`, erster)
    else if (r.vergleich) zeige('vergleich1', r.vergleich[1])
  }

  return (
    <>
      <div role="status" className="mb-3 flex items-center gap-3">
        {aufgedeckt ? <Eye aria-hidden="true" className="size-10 shrink-0 text-leise" strokeWidth={1.6} /> : <CircleCheck aria-hidden="true" className={`size-10 shrink-0 ${sauber ? 'text-gut' : 'text-leise'}`} strokeWidth={1.6} />}
        <div className="flex-1">
          <h2 className="text-[18px] leading-6 font-semibold">{aufgedeckt ? GEZEIGT[ziel] : LERNZIEL[ziel]}</h2>
          {(plan || schluss) && <p className="text-[15.5px] leading-[20px] text-leise">{schluss ?? (erzwungen ? 'Das Matt ist erzwungen.' : `${gegnerName(ich)} kann es noch verhindern.`)}</p>}
        </div>
      </div>

      {eigene && damals && (
        <div className="mb-3 rounded-[10px] bg-karte px-3 py-2.5">
          <p className="flex items-center gap-2 text-[16px] leading-[22px] font-semibold"><History aria-hidden="true" className="size-[18px] shrink-0 text-weg" />Aus deiner eigenen Partie</p>
          <p className="mt-0.5 text-[16px] leading-[22px]">{fundText(eigene)}</p>
          <button type="button" aria-pressed={ansicht?.name === 'damals'} onClick={() => (ansicht?.name === 'damals' && r.vergleich ? zeige('vergleich1', r.vergleich[1]) : zeige('damals', damals))} className="mt-0.5 flex min-h-10 items-center text-[16px] text-weg">
            {ansicht?.name === 'damals' ? 'Zurück zum besseren Zug' : 'Deinen Zug von damals zeigen'}
          </button>
          {ansicht?.name === 'damals' && <p role="status" className="text-[16px] leading-[22px]">{damals.text}</p>}
        </div>
      )}

      {r.vergleich && (
        <>
          <Segmente name="Vergleich" wert={ansicht?.name === 'vergleich0' ? '0' : ansicht?.name === 'vergleich1' ? '1' : ''} onChange={(w) => zeige(`vergleich${w}`, r.vergleich![Number(w)])} wahl={r.vergleich.map((b, i) => ({ wert: String(i), text: b.titel }))} />
          <p aria-live="polite" className="mt-2.5 min-h-[44px] text-[16px] leading-[22px] whitespace-pre-line">{r.vergleich[ansicht?.name === 'vergleich0' ? 0 : 1].text}</p>
        </>
      )}

      {r.schritte.length > 0 && (
        <Klappe icon={Route} titel={a.art === 'sofort' ? 'So geht es matt' : 'So entstand der Angriff'} offen={offen === 'weg'} onClick={() => klappe('weg', r.schritte[0])}>
          <div className="flex items-center gap-1">
            <Pfeilknopf icon={ChevronLeft} name="Voriger Zug" disabled={schritt === 0} onClick={() => zeige(`weg${schritt - 1}`, r.schritte[schritt - 1])} />
            <p aria-live="polite" className="min-h-[44px] flex-1 text-[16px] leading-[22px]">
              <span className="block text-[14px] leading-[17px] text-leise">Zug {schritt + 1} von {r.schritte.length}</span>
              <b className="font-semibold">{r.schritte[schritt].titel}.</b> {r.schritte[schritt].text}
            </p>
            <Pfeilknopf icon={ChevronRight} name="Nächster Zug" disabled={schritt === r.schritte.length - 1} onClick={() => zeige(`weg${schritt + 1}`, r.schritte[schritt + 1])} />
          </div>
        </Klappe>
      )}

      {r.fragen.length > 0 && (
        <Klappe icon={ListChecks} titel="Die fünf Fragen" offen={offen === 'fragen'} onClick={() => klappe('fragen', r.fragen[0])}>
          <Fragenliste fragen={r.fragen} gezeigt={ansicht?.name.startsWith('fragen') ? Number(ansicht.name.slice(6)) : null} onWahl={(i) => zeige(`fragen${i}`, r.fragen[i])} />
        </Klappe>
      )}

      <p className="mt-3 text-[16px] leading-[22px]">
        {paar && a.art !== 'anders' ? <><b className="font-semibold text-weg">{AUFBAUTEN[paar].name}: </b>{AUFBAUTEN[paar].merke}</> : <><b className="font-semibold text-weg">Merke: </b>{merksatz(a)}</>}
      </p>
    </>
  )
}

/** Zu jeder Stellung immer derselbe Satz. Bei gescheiterten Angriffen geht es um den Gegner. */
const merksatz = (a: Aufbauaufgabe) => (a.art === 'anders' ? MERKSAETZE[5] : MERKSAETZE[a.start.length % MERKSAETZE.length])

function damaligerZug(e: EigenerAufbau, davor: Move): Blick | null {
  const wert = e.zuege.at(-1)!
  const zug = spieleUci(new Chess(davor.after), wert.uci)
  if (!zug) return null
  const grund = warumScheitert(zug, uciIn(e.zuege, zug)?.folge ?? [], gegnerName(zug.color))
  const text = e.fund === 'verfrueht' ? grund.text : `Du hast ${zugInWorten(zug)} gespielt.`
  return { titel: 'Dein Zug', text, fen: zug.after, letzter: zug, felder: [], pfeile: e.fund === 'verfrueht' ? grund.pfeile : [] }
}

function Klappe({ icon: Icon, titel, offen, onClick, children }: { icon: LucideIcon; titel: string; offen: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <div className="mt-2 rounded-[10px] bg-karte">
      <button type="button" aria-expanded={offen} onClick={onClick} className="relative flex min-h-12 w-full items-center gap-3 rounded-[10px] px-3 text-left text-[16.5px] font-medium transition-colors hover:bg-karte-hoch">
        <Icon aria-hidden="true" className="size-[21px] shrink-0 text-weg" strokeWidth={1.9} />
        <span className="flex-1">{titel}</span>
        <ChevronDown aria-hidden="true" className={`size-5 shrink-0 text-leise transition-transform ${offen ? 'rotate-180' : ''}`} />
        <Tipphaptik />
      </button>
      {offen && <div className="px-1.5 pb-2">{children}</div>}
    </div>
  )
}

function Pfeilknopf({ icon: Icon, name, disabled, onClick }: { icon: LucideIcon; name: string; disabled: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-label={name} disabled={disabled} onClick={onClick} className="relative flex size-11 shrink-0 items-center justify-center rounded-lg text-weg transition-colors hover:bg-karte-hoch disabled:text-leise/40">
      <Icon aria-hidden="true" className="size-6" />
      <Tipphaptik />
    </button>
  )
}
