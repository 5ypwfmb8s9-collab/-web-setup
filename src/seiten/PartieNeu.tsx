import { useEffect, type ReactNode } from 'react'
import { Knopf, Schalter } from '../bausteine/Bedienung'
import { Liste, Ueberschrift } from '../bausteine/Liste'
import { Unterseite } from '../bausteine/Rahmen'
import { figurBild } from '../brett/figuren'
import { analyseEngine, gegnerEngine } from '../engine/engines'
import { STUFEN } from '../engine/stufen'
import { vibriere } from '../haptik/haptik'
import { Tipphaptik } from '../haptik/Tipphaptik'
import { gehe } from '../navigation'
import { partie, usePartie } from '../partie/laufend'
import { aendere, useEinstellung } from '../speicher/einstellungen'

/** Was dich auf der gewählten Stufe erwartet. */
const ERWARTUNG = [
  'Die leichteste Stufe. Gut für deine ersten Partien.',
  'Etwas stärker, aber immer noch für den Anfang gedacht.',
  'Der nächste Schritt, wenn du Stufe 2 meistens schlägst.',
  'Die Mitte. Hier lohnt es sich, mit einem Plan zu spielen.',
  'Für dich, wenn Stufe 4 zu leicht geworden ist.',
  'Schwer. Schau vor jedem Zug, was der Gegner droht.',
  'Sehr schwer. Etwas für geübte Spieler.',
  'Stockfish ohne eingebaute Schwäche. Gut, um viel zu sehen.',
]

export function PartieNeu() {
  const wahl = useEinstellung('spiel')
  const laufend = usePartie()
  const offen = laufend !== null && !laufend.ende && laufend.zuege.length > 0
  const stufe = STUFEN[wahl.stufe - 1]
  const gegner = wahl.farbe === 'b' ? 'w' : 'b'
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
      <Ueberschrift>Wie stark soll Stockfish spielen?</Ueberschrift>
      <div role="radiogroup" aria-label="Spielstärke" className="-mx-4 grid grid-cols-8 breit:mx-0">
        {STUFEN.map((s, i) => (
          <Feld key={s.nummer} an={wahl.stufe === s.nummer} hell={i % 2 === 1} name={`Stufe ${s.nummer}, ${s.name}`} onClick={() => aendere('spiel', { stufe: s.nummer })} className="aspect-square">
            {wahl.stufe === s.nummer
              ? <><img src={figurBild(gegner, 'k')} alt="" className="size-full" /><span className="absolute top-0.5 left-1 text-[13px] leading-4 font-semibold tabular-nums">{s.nummer}</span></>
              : <span className="font-titel text-[21px] font-medium tabular-nums">{s.nummer}</span>}
          </Feld>
        ))}
      </div>
      <p className="mt-3 text-[16px] leading-[22px]"><b className="font-semibold">{stufe.name}. </b><span className="text-leise">{ERWARTUNG[wahl.stufe - 1]}</span></p>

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
    </Unterseite>
  )
}

/** Brettfeld zum Auswählen. Das gewählte bekommt den violetten Rahmen. */
function Feld({ an, hell, name, onClick, className, children }: { an: boolean; hell: boolean; name: string; onClick: () => void; className: string; children: ReactNode }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={an}
      aria-label={name}
      onClick={() => { vibriere('tick'); onClick() }}
      className={`relative flex items-center justify-center text-tinte transition-[filter] ${hell ? 'bg-hell' : 'bg-dunkel'} ${an ? 'z-1 shadow-[inset_0_0_0_4px_#7a52e8]' : 'hover:brightness-108'} ${className}`}
    >
      {children}
      <Tipphaptik />
    </button>
  )
}
