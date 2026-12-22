import { useRef, useState, type PointerEvent } from 'react'
import type { Chess, Color, PieceSymbol, Square } from 'chess.js'
import { FIGURNAMEN } from '../game/rules'

const DATEIEN = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const

/** Bilddatei einer Figur, z. B. "wk" für weißen König. */
function figurBild(farbe: Color, figur: PieceSymbol): string {
  return `${import.meta.env.BASE_URL}pieces/${farbe}${figur}.svg`
}

interface Props {
  spiel: Chess
  auswahl: Square | null
  ziele: Square[]
  letzter: { von: Square; nach: Square } | null
  schach: Square | null
  pfeil: { von: Square; nach: Square } | null
  /** Felder-Markierungen aus der Felder-Ansicht: Farbe und Kategorie je Feld. */
  markierungen?: Map<Square, { farbe: string; art: string }>
  /** Zugsymbol oben rechts an dem Feld, auf das der letzte Zug geführt hat. */
  zugSymbol?: { feld: Square; text: string; hintergrund: string; textfarbe: string; titel: string } | null
  gesperrt: boolean
  onZug: (von: Square, nach: Square) => void
  onAuswahl: (sq: Square | null) => void
}

interface Ziehen {
  von: Square
  startX: number
  startY: number
  x: number
  y: number
  bewegt: boolean
  farbe: Color
  figur: PieceSymbol
}

export function Brett({
  spiel,
  auswahl,
  ziele,
  letzter,
  schach,
  pfeil,
  markierungen,
  zugSymbol,
  gesperrt,
  onZug,
  onAuswahl,
}: Props) {
  const brettRef = useRef<HTMLDivElement>(null)
  const [ziehen, setZiehen] = useState<Ziehen | null>(null)
  const groesse = 'min(calc((100vw - 2rem) / 8), 60px)'

  function feldAn(e: PointerEvent<HTMLDivElement>): Square | null {
    const rect = brettRef.current?.getBoundingClientRect()
    if (!rect) return null
    const spalte = Math.floor(((e.clientX - rect.left) / rect.width) * 8)
    const zeile = Math.floor(((e.clientY - rect.top) / rect.height) * 8)
    if (spalte < 0 || spalte > 7 || zeile < 0 || zeile > 7) return null
    return (DATEIEN[spalte] + (8 - zeile)) as Square
  }

  function druecken(e: PointerEvent<HTMLDivElement>) {
    if (gesperrt) return
    const sq = feldAn(e)
    if (!sq) return
    const figur = spiel.get(sq)
    if (!figur || figur.color !== spiel.turn()) return
    brettRef.current?.setPointerCapture(e.pointerId)
    setZiehen({
      von: sq,
      startX: e.clientX,
      startY: e.clientY,
      x: e.clientX,
      y: e.clientY,
      bewegt: false,
      farbe: figur.color,
      figur: figur.type,
    })
  }

  function bewegen(e: PointerEvent<HTMLDivElement>) {
    if (!ziehen) return
    const distanz = Math.hypot(e.clientX - ziehen.startX, e.clientY - ziehen.startY)
    setZiehen({
      ...ziehen,
      x: e.clientX,
      y: e.clientY,
      bewegt: ziehen.bewegt || distanz > 8,
    })
  }

  function loslassen(e: PointerEvent<HTMLDivElement>) {
    const sq = feldAn(e)
    const aktuell = ziehen
    setZiehen(null)
    if (aktuell) {
      if (aktuell.bewegt) {
        if (sq && sq !== aktuell.von) onZug(aktuell.von, sq)
        else onAuswahl(null)
        return
      }
      // Antippen einer eigenen Figur: auswählen oder die Auswahl aufheben.
      onAuswahl(auswahl === aktuell.von ? null : aktuell.von)
      return
    }
    // Antippen eines Zielfelds der aktuellen Auswahl.
    if (auswahl && sq && ziele.includes(sq)) {
      onZug(auswahl, sq)
      return
    }
    onAuswahl(null)
  }

  const zeilen = [0, 1, 2, 3, 4, 5, 6, 7]
  const spalten = [0, 1, 2, 3, 4, 5, 6, 7]

  return (
    <div className="relative mx-auto" style={{ width: `min(calc(100vw - 2rem), 480px)` }}>
      <div
        ref={brettRef}
        role="grid"
        aria-label="Schachbrett"
        className="relative grid touch-none select-none grid-cols-8 overflow-hidden rounded-lg shadow-lg"
        onPointerDown={druecken}
        onPointerMove={bewegen}
        onPointerUp={loslassen}
        onPointerCancel={() => setZiehen(null)}
      >
        {zeilen.map((z) =>
          spalten.map((s) => {
            const sq = (DATEIEN[s] + (8 - z)) as Square
            const figur = spiel.get(sq)
            const hell = (z + s) % 2 === 0
            const istLetzter = letzter && (letzter.von === sq || letzter.nach === sq)
            const istZiel = ziele.includes(sq)
            const istSchach = schach === sq
            const istAuswahl = auswahl === sq
            const wird_gezogen = ziehen?.bewegt && ziehen.von === sq
            const farbe = hell ? 'bg-amber-100' : 'bg-emerald-800'
            return (
              <div
                key={sq}
                data-square={sq}
                role="gridcell"
                aria-label={
                  figur
                    ? `${sq}: ${figur.color === 'w' ? 'Weiße' : 'Schwarze'} ${FIGURNAMEN[figur.type]}`
                    : `${sq}: leer`
                }
                className={`relative flex aspect-square items-center justify-center ${farbe}`}
                style={{ width: groesse }}
              >
                {istLetzter && <div className="absolute inset-0 bg-yellow-300/50" />}
                {istAuswahl && <div className="absolute inset-0 ring-4 ring-inset ring-sky-400" />}
                {istSchach && <div className="absolute inset-0 bg-red-500/70" />}
                {markierungen?.get(sq) && (
                  <div
                    data-markierung={markierungen.get(sq)?.art}
                    className="absolute inset-0"
                    style={{ backgroundColor: markierungen.get(sq)?.farbe }}
                  />
                )}
                {istZiel && !figur && (
                  <div className="absolute h-[28%] w-[28%] rounded-full bg-stone-900/35" />
                )}
                {istZiel && figur && (
                  <div className="absolute inset-0 ring-4 ring-inset ring-stone-900/40" />
                )}
                {zugSymbol?.feld === sq && (
                  <span
                    data-zugsymbol={zugSymbol.text}
                    title={zugSymbol.titel}
                    aria-label={zugSymbol.titel}
                    className={`absolute right-0.5 top-0.5 z-10 flex h-[46%] min-w-[46%] items-center justify-center rounded-full px-0.5 font-bold leading-none shadow-md ring-2 ring-stone-900/60 ${zugSymbol.hintergrund} ${zugSymbol.textfarbe}`}
                    style={{ fontSize: 'clamp(9px, 2.6vw, 13px)' }}
                  >
                    {zugSymbol.text}
                  </span>
                )}
                {figur && !wird_gezogen && (
                  <img
                    src={figurBild(figur.color, figur.type)}
                    alt=""
                    draggable={false}
                    className="pointer-events-none relative h-[92%] w-[92%] select-none drop-shadow-[0_2px_2px_rgba(0,0,0,0.35)]"
                  />
                )}
                {s === 0 && (
                  <span className={`absolute left-0.5 top-0 text-[10px] font-bold ${hell ? 'text-emerald-800' : 'text-amber-100'}`}>
                    {8 - z}
                  </span>
                )}
                {z === 7 && (
                  <span className={`absolute bottom-0 right-0.5 text-[10px] font-bold ${hell ? 'text-emerald-800' : 'text-amber-100'}`}>
                    {DATEIEN[s]}
                  </span>
                )}
              </div>
            )
          }),
        )}

        {pfeil && (
          <svg
            className="pointer-events-none absolute inset-0 h-full w-full"
            viewBox="0 0 8 8"
            aria-hidden="true"
          >
            <defs>
              <marker id="spitze" markerWidth="4" markerHeight="4" refX="2" refY="2" orient="auto">
                <path d="M0,0 L4,2 L0,4 z" fill="#38bdf8" />
              </marker>
            </defs>
            <line
              x1={DATEIEN.indexOf(pfeil.von[0] as (typeof DATEIEN)[number]) + 0.5}
              y1={8 - Number(pfeil.von[1]) + 0.5}
              x2={DATEIEN.indexOf(pfeil.nach[0] as (typeof DATEIEN)[number]) + 0.5}
              y2={8 - Number(pfeil.nach[1]) + 0.5}
              stroke="#38bdf8"
              strokeWidth="0.22"
              strokeLinecap="round"
              opacity="0.85"
              markerEnd="url(#spitze)"
            />
          </svg>
        )}
      </div>

      {ziehen?.bewegt && (
        <img
          src={figurBild(ziehen.farbe, ziehen.figur)}
          alt=""
          draggable={false}
          className="pointer-events-none fixed z-50 drop-shadow-[0_4px_4px_rgba(0,0,0,0.4)]"
          style={{
            left: ziehen.x,
            top: ziehen.y,
            width: groesse,
            height: groesse,
            transform: 'translate(-50%, -50%)',
          }}
        />
      )}
    </div>
  )
}
