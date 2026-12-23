import { useEffect } from 'react'
import type { Color, Move } from 'chess.js'
import { Blatt, Knopf, Segmente } from '../bausteine/Bedienung'
import { analyseEngine, gegnerEngine } from '../engine/engines'
import { uciVon } from '../game/notation'
import { gehe } from '../navigation'
import { aendere, useEinstellung } from '../speicher/einstellungen'
import { partie, usePartie } from './laufend'
import { Staerke } from './Spielwahl'
import { spiele } from '../ton/ton'

/** Startet eine Partie gegen Stockfish nach den Zügen einer Eröffnung. */
export function PartieAb({ offen, onZu, zuege, farbe, onFarbe }: { offen: boolean; onZu: () => void; zuege: Move[]; farbe: Color; onFarbe: (f: Color) => void }) {
  const wahl = useEinstellung('spiel')
  const laufend = usePartie()
  const verwirft = laufend !== null && !laufend.ende && laufend.zuege.length > 0
  useEffect(() => {
    if (!offen) return
    void analyseEngine.bereit()
    void gegnerEngine.bereit()
  }, [offen])
  function starten() {
    partie.neu({ farbe, stufe: wahl.stufe, lernmodus: wahl.lernmodus, uci: zuege.map(uciVon) }, false)
    spiele('start')
    onZu()
    gehe('/partie')
  }
  return (
    <Blatt titel="Gegen Stockfish" offen={offen} onZu={onZu}>
      <p className="mb-3 text-[16px] leading-[22px] text-leise">Die Partie beginnt mit der Stellung auf dem Brett.</p>
      <Segmente name="Deine Farbe" wert={farbe} onChange={onFarbe} wahl={[{ wert: 'w', text: 'Du spielst Weiß' }, { wert: 'b', text: 'Du spielst Schwarz' }]} />
      <h3 className="mt-5 mb-3 text-[17px] font-semibold">Stärke von Stockfish</h3>
      <Staerke stufe={wahl.stufe} gegner={farbe === 'w' ? 'b' : 'w'} onChange={(stufe) => aendere('spiel', { stufe })} />
      <Knopf art="haupt" className="mt-5 min-h-[54px] w-full text-[17px]" onClick={starten}>Partie starten</Knopf>
      {verwirft && <p className="mt-2.5 text-center text-[14.5px] text-leise">Deine laufende Partie wird dabei verworfen.</p>}
    </Blatt>
  )
}
