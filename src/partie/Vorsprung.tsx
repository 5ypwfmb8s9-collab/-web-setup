import { useMemo } from 'react'
import type { Color } from 'chess.js'
import { figurBild } from '../brett/figuren'
import { vorsprung } from '../coach/material'
import { anzahl, liste } from '../coach/sprache'

/** Wer hat mehr Figuren? Zeigt die gewonnenen Figuren der führenden Seite, aus Sicht des Spielers mit Vorzeichen. */
export function Vorsprung({ fen, ich, gegner = 'Stockfish' }: { fen: string; ich: Color; gegner?: string }) {
  const { fuehrend, figuren, wert } = useMemo(() => {
    const andere: Color = ich === 'w' ? 'b' : 'w'
    const mein = vorsprung(fen, ich)
    return mein.wert > 0 ? { fuehrend: ich, ...mein } : { fuehrend: andere, ...vorsprung(fen, andere) }
  }, [fen, ich])
  if (wert <= 0) return null
  const gewonnen: Color = fuehrend === 'w' ? 'b' : 'w'
  const arten = [...new Set(figuren)]
  const was = liste(arten.map((a) => anzahl(a, figuren.filter((f) => f === a).length)))
  const vorn = fuehrend === ich
  return (
    <span role="img" aria-label={`${vorn ? 'Du hast' : `${gegner} hat`} ${was} mehr`} className="flex shrink-0 items-center">
      {figuren.slice(0, 7).map((f, i) => (
        <img key={i} src={figurBild(gewonnen, f)} alt="" className={`-mr-[5px] size-[19px] ${gewonnen === 'b' ? '[filter:drop-shadow(0_0_0.7px_#fff)_drop-shadow(0_0_0.7px_#ddd)]' : ''}`} />
      ))}
      <span className={`ml-[9px] text-[14px] font-medium tabular-nums ${vorn ? 'text-gut' : 'text-schlecht'}`}>{vorn ? '+' : '−'}{wert}</span>
    </span>
  )
}
