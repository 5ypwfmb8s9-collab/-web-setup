import { useEffect } from 'react'
import { BookOpen } from 'lucide-react'
import { Knopf, Schalter } from '../bausteine/Bedienung'
import { Liste, Ueberschrift, Zeile } from '../bausteine/Liste'
import { Unterseite } from '../bausteine/Rahmen'
import { figurBild } from '../brett/figuren'
import { analyseEngine, gegnerEngine } from '../engine/engines'
import { gehe } from '../navigation'
import { partie, usePartie } from '../partie/laufend'
import { Feld, Staerke } from '../partie/Spielwahl'
import { aendere, useEinstellung } from '../speicher/einstellungen'
import { spiele } from '../ton/ton'

export function PartieNeu() {
  const wahl = useEinstellung('spiel')
  const laufend = usePartie()
  const offen = laufend !== null && !laufend.ende && laufend.zuege.length > 0
  const gegner = wahl.farbe === 'b' ? 'w' : 'b'
  // Wer hier ist, braucht Stockfish gleich. So ist er beim ersten Zug schon wach.
  useEffect(() => {
    void analyseEngine.bereit()
    void gegnerEngine.bereit()
  }, [])

  function starten() {
    const farbe = wahl.farbe === 'zufall' ? (Math.random() < 0.5 ? 'w' : 'b') : wahl.farbe
    partie.neu({ farbe, stufe: wahl.stufe, lernmodus: wahl.lernmodus }, false)
    spiele('start')
    gehe('/partie', { ersetzen: true, art: 'vor' })
  }

  return (
    <Unterseite titel="Neue Partie" ziel="/">
      <Ueberschrift>Wie stark soll Stockfish spielen?</Ueberschrift>
      <Staerke stufe={wahl.stufe} gegner={gegner} onChange={(stufe) => aendere('spiel', { stufe })} />

      <Ueberschrift>Deine Farbe</Ueberschrift>
      <div role="radiogroup" aria-label="Deine Farbe" className="-mx-4 grid grid-cols-3 breit:mx-0">
        {([['w', 'Weiß'], ['zufall', 'Zufall'], ['b', 'Schwarz']] as const).map(([wert, name], i) => (
          <Feld key={wert} an={wahl.farbe === wert} hell={i % 2 === 1} name={name} onClick={() => aendere('spiel', { farbe: wert })} className="h-[112px] flex-col">
            {wert === 'zufall'
              ? <span className="flex h-[70px] items-center"><img src={figurBild('w', 'k')} alt="" className="size-[52px]" /><img src={figurBild('b', 'k')} alt="" className="-ml-4 size-[52px]" /></span>
              : <img src={figurBild(wert, 'k')} alt="" className="size-[70px]" />}
            <span className="text-[16px] leading-5 font-semibold">{name}</span>
          </Feld>
        ))}
      </div>

      <Liste className="mt-6">
        <Schalter an={wahl.lernmodus} onChange={(lernmodus) => aendere('spiel', { lernmodus })} titel="Lernmodus" text="Vor jedem Zug eine Frage zur Stellung, mit Tipps in drei Stufen" />
      </Liste>

      <Knopf art="haupt" className="mt-6 min-h-[56px] w-full text-[18px]" onClick={starten}>Partie starten</Knopf>
      {offen && <p className="mt-2.5 text-center text-[14.5px] text-leise">Deine laufende Partie wird dabei verworfen.</p>}

      <Liste className="mt-7">
        <Zeile icon={BookOpen} titel="Mit einer Eröffnung beginnen" text="Wähl auf dem Brett die ersten Züge und spiel von dort weiter" zu={`/lernen/erkunden${wahl.farbe === 'b' ? '/b' : ''}`} />
      </Liste>
    </Unterseite>
  )
}
