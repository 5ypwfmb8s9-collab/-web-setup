import { memo } from 'react'
import type { Color } from 'chess.js'
import { istHell } from '../lernen/felder'
import { figurenAus } from './abgleich'
import { figurBild } from './figuren'
import { punktVon } from './geometrie'

interface Props {
  fen: string
  unten?: Color
  letzter?: { from: string; to: string } | null
  className?: string
}

/** Kleines Vorschaubrett ohne Bedienung, für Listen mit vielen Stellungen. */
export const MiniBrett = memo(function MiniBrett({ fen, unten = 'w', letzter, className }: Props) {
  return (
    <div aria-hidden="true" data-mini={fen} className={`mini-brett ${className ?? ''}`}>
      {letzter && [letzter.from, letzter.to].filter(Boolean).map((feld) => {
        const { s, z } = punktVon(feld, unten)
        return <span key={feld} className={istHell(feld as 'a1') ? 'mini-hell' : 'mini-dunkel'} style={{ left: `${s * 12.5}%`, top: `${z * 12.5}%` }} />
      })}
      {figurenAus(fen).map((f) => {
        const { s, z } = punktVon(f.feld, unten)
        return <img key={f.feld} src={figurBild(f.farbe, f.art)} alt="" draggable={false} decoding="async" style={{ left: `${s * 12.5}%`, top: `${z * 12.5}%` }} />
      })}
    </div>
  )
})
