import { useEffect } from 'react'
import { Shuffle } from 'lucide-react'
import { Knopf, Schalter, Segmente } from '../bausteine/Bedienung'
import { Karte, Ueberschrift } from '../bausteine/Liste'
import { Unterseite } from '../bausteine/Rahmen'
import { figurBild } from '../brett/figuren'
import { analyseEngine, gegnerEngine } from '../engine/engines'
import { STUFEN } from '../engine/stufen'
import { gehe } from '../navigation'
import { partie, usePartie } from '../partie/laufend'
import { aendere, useEinstellung } from '../speicher/einstellungen'

export function PartieNeu() {
  const wahl = useEinstellung('spiel')
  const laufend = usePartie()
  const offen = laufend !== null && !laufend.ende && laufend.zuege.length > 0
  const stufe = STUFEN[wahl.stufe - 1]
  // Wer hier ist, braucht Stockfish gleich. So ist er beim ersten Zug schon wach.
  useEffect(() => {
    void analyseEngine.bereit()
    void gegnerEngine.bereit()
  }, [])

  function starten() {
    const farbe = wahl.farbe === 'zufall' ? (Math.random() < 0.5 ? 'w' : 'b') : wahl.farbe
    partie.neu({ farbe, stufe: wahl.stufe, lernmodus: wahl.lernmodus }, false)
    gehe('/partie', { ersetzen: true, art: 'vor' })
  }

  return (
    <Unterseite titel="Neue Partie" ziel="/">
      <Ueberschrift neben={<span className="text-[15px] text-orange">{stufe.name}</span>}>Spielstärke</Ueberschrift>
      <div role="radiogroup" aria-label="Spielstärke" className="grid grid-cols-8 gap-1.5">
        {STUFEN.map((s) => (
          <button
            key={s.nummer}
            type="button"
            role="radio"
            aria-checked={wahl.stufe === s.nummer}
            aria-label={`Stufe ${s.nummer}, ${s.name}`}
            onClick={() => aendere('spiel', { stufe: s.nummer })}
            className={`flex h-[52px] items-center justify-center rounded-[11px] text-[19px] font-semibold tabular-nums transition-colors ${wahl.stufe === s.nummer ? 'bg-orange text-auf-orange' : 'bg-karte hover:bg-karte-hoch'}`}
          >
            {s.nummer}
          </button>
        ))}
      </div>
      <p className="mt-2 text-[13.5px] text-leise">Stufe 1 übersieht oft etwas, Stufe 8 spielt mit voller Stärke. Der Coach rechnet immer mit voller Stärke.</p>

      <Ueberschrift>Deine Farbe</Ueberschrift>
      <Segmente
        name="Deine Farbe"
        wert={wahl.farbe}
        onChange={(farbe) => aendere('spiel', { farbe })}
        wahl={[
          { wert: 'w', text: <><img src={figurBild('w', 'k')} alt="" className="size-7" />Weiß</>, label: 'Weiß' },
          { wert: 'zufall', text: <><Shuffle aria-hidden="true" className="size-5" />Zufall</>, label: 'Zufall' },
          { wert: 'b', text: <><img src={figurBild('b', 'k')} alt="" className="size-7 [filter:drop-shadow(0_0_1px_#fff)]" />Schwarz</>, label: 'Schwarz' },
        ]}
      />

      <Ueberschrift>Lernen</Ueberschrift>
      <Karte>
        <Schalter an={wahl.lernmodus} onChange={(lernmodus) => aendere('spiel', { lernmodus })} titel="Lernmodus" text="Vor jedem Zug eine Frage zur Stellung, mit Tipps in drei Stufen" />
      </Karte>

      <Knopf art="haupt" className="mt-7 min-h-[54px] w-full text-[17px]" onClick={starten}>Partie starten</Knopf>
      {offen && <p className="mt-2.5 text-center text-[13.5px] text-leise">Deine laufende Partie wird dabei verworfen.</p>}
    </Unterseite>
  )
}
