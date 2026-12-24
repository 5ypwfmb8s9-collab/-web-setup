import { useEffect, useMemo, useState } from 'react'
import { CircleHelp } from 'lucide-react'
import { MINDEST_ZUEGE, einschaetzungen, eloSchnitt, leistungIn } from '../analyse/elo'
import { Blatt } from '../bausteine/Bedienung'
import { Denkpunkte } from '../bausteine/Denkpunkte'
import { figurBild } from '../brett/figuren'
import { usePartien } from './gespeichert'
import { partie } from './laufend'
import { stammVon, type PartieZustand } from './steuerung'

/** Untere Grenze der acht Felder, über die der König zieht. */
const FELDER = [400, 700, 1000, 1300, 1600, 1900, 2200, 2500]
const ZIEHEN_MS = 900

/** Die Elo dieser Partie: Die Zahl zählt hoch, und dein König zieht auf der Reihe an seinen Platz. */
export function EloTafel({ z }: { z: PartieZustand }) {
  const gespeichert = usePartien()
  const [offen, setOffen] = useState(false)
  const leistung = useMemo(() => leistungIn(z), [z])
  const frueher = useMemo(() => gespeichert?.filter((p) => p.id !== z.id) ?? null, [gespeichert, z.id])
  const hier = useMemo(() => (frueher ? einschaetzungen([...frueher, { id: z.id, datum: z.beginn, leistung }]).get(z.id) : undefined), [frueher, z.id, z.beginn, leistung])
  const schnitt = useMemo(() => (frueher ? eloSchnitt(einschaetzungen(frueher)) : null), [frueher])
  // Über die letzten Züge rechnet Stockfish nach dem Ende noch einen Moment.
  const rechnet = frueher === null || partie.bewertetNoch

  if (!rechnet && !hier) return <p className="mt-4 text-[16px] leading-[22px] text-leise">Für eine Elo war die Partie zu kurz. Ab {MINDEST_ZUEGE} eigenen Zügen gibt es eine.</p>
  return (
    <>
      <button type="button" onClick={() => setOffen(true)} disabled={rechnet} className="mt-3 flex h-[50px] w-full items-center gap-3 text-left">
        {rechnet || !hier
          ? <span className="flex items-center gap-2 text-[16px] text-leise">Stockfish schätzt deine Elo<Denkpunkte /></span>
          : (
            <>
              <Zaehler ziel={hier.elo} />
              <span className="min-w-0 flex-1">
                <span className="block text-[16.5px] leading-[21px] font-medium">Deine Elo in dieser Partie</span>
                <span className="block text-[14.5px] leading-[19px] text-leise">{hier.mitHilfe ? 'Mit Hilfe gespielt' : schnitt ? `Bisher im Schnitt ${schnitt}` : 'Geschätzt aus deinen Zügen'}</span>
              </span>
              <CircleHelp aria-label="Wie entsteht die Zahl?" className="size-5 shrink-0 text-leise" strokeWidth={1.9} />
            </>
          )}
      </button>
      <Reihe elo={rechnet ? undefined : hier?.elo} farbe={z.farbe} />
      <Blatt titel="Deine Elo" offen={offen} onZu={() => setOffen(false)}>
        <div className="grid gap-2.5 text-[16px] leading-[22px]">
          {hier?.mitHilfe && (
            <p className="font-medium">
              {stammVon(z.id) !== z.id
                ? 'Hier hast du nach dem Ende von einer früheren Stellung aus weitergespielt. Solche Partien zählen nicht zu deinem Schnitt.'
                : 'In dieser Partie hat der Coach fast alle Züge gezeigt, deshalb zählt sie nicht zu deinem Schnitt. Spiel einmal ohne „Dein Plan“, dann siehst du, wie stark du allein bist.'}
            </p>
          )}
          <p>Stockfish misst, wie viel Gewinnchance deine Züge gekostet haben. Die Zahl zeigt, bei welcher Elo Spieler auf Lichess im Schnitt genauso ziehen. Ob du gewonnen hast, spielt keine Rolle.</p>
          <p>Es zählen nur Züge, die du allein gefunden hast. Hat der Coach vorher Züge gezeigt, zählt deiner nicht. Nimmst du einen zurück, zählt der erste Versuch.</p>
          <p>Eine einzelne Partie kann um 400 Punkte danebenliegen, der Schnitt aus zehn Partien ist genauer. Auf chess.com ist die Zahl bei gleicher Stärke meist etwas niedriger.</p>
        </div>
      </Blatt>
    </>
  )
}

function Zaehler({ ziel }: { ziel: number }) {
  const [stand, setStand] = useState(() => (matchMedia('(prefers-reduced-motion: reduce)').matches ? ziel : FELDER[0]))
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const beginn = performance.now()
    let bild = 0
    const weiter = () => {
      const t = Math.min(1, (performance.now() - beginn) / ZIEHEN_MS)
      setStand(FELDER[0] + Math.round(((ziel - FELDER[0]) * (1 - (1 - t) ** 3)) / 50) * 50)
      if (t < 1) bild = requestAnimationFrame(weiter)
    }
    bild = requestAnimationFrame(weiter)
    return () => cancelAnimationFrame(bild)
  }, [ziel])
  return (
    <>
      <span aria-hidden="true" className="min-w-[96px] font-titel text-[46px] leading-none font-semibold tabular-nums">{stand}</span>
      <span className="sr-only">Etwa {ziel}</span>
    </>
  )
}

function Reihe({ elo, farbe }: { elo: number | undefined; farbe: 'w' | 'b' }) {
  const ziel = elo === undefined ? 0 : FELDER.findLastIndex((f) => elo >= f)
  const [platz, setPlatz] = useState(0)
  // Erst steht der König am Anfang der Reihe, im nächsten Bild zieht er los.
  useEffect(() => {
    const bild = requestAnimationFrame(() => setPlatz(ziel))
    return () => cancelAnimationFrame(bild)
  }, [ziel])
  return (
    <div aria-hidden="true" className="relative -mx-4 mt-2 grid h-[54px] grid-cols-8 text-tinte knapp:h-11">
      {FELDER.map((f, i) => (
        <span key={f} className={`flex items-end justify-center pb-1 text-[13.5px] font-medium tabular-nums ${i % 2 === 0 ? 'bg-dunkel' : 'bg-hell'}`}>{elo !== undefined && i === ziel ? '' : f}</span>
      ))}
      {elo !== undefined && (
        <span className="absolute inset-y-0 left-0 flex w-1/8 items-center justify-center transition-transform ease-[cubic-bezier(0.2,0.8,0.2,1)] motion-reduce:transition-none" style={{ transform: `translateX(${platz * 100}%)`, transitionDuration: `${ZIEHEN_MS}ms` }}>
          <img src={figurBild(farbe, 'k')} alt="" className="h-full" />
        </span>
      )}
    </div>
  )
}
