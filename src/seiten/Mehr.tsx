import { useState } from 'react'
import { CircleQuestionMark, Cpu, Info, MessageSquareText, Smartphone, Sparkles, Volume2 } from 'lucide-react'
import { Auswahl, Blatt, Schalter } from '../bausteine/Bedienung'
import { Karte, Ueberschrift, Zeile } from '../bausteine/Liste'
import { TabSeite } from '../bausteine/Rahmen'
import { GRUENDLICH_TEXT } from '../engine/stufen'
import { SPRACHEN } from '../coach/niveau'
import { haptikArt, vibriere } from '../haptik/haptik'
import { modellZu } from '../ki/modelle'
import { laeuftAlsApp } from '../installieren'
import { Zeichenerklaerung } from '../partie/Zeichenerklaerung'
import { aendere, useEinstellung } from '../speicher/einstellungen'
import type { Klang } from '../ton/klang'
import { kannTrotzStumm, setzeTonSitzung, spiele } from '../ton/ton'

const HOERPROBEN: { klang: Klang; text: string }[] = [
  { klang: 'zug', text: 'Zug' },
  { klang: 'schlagen', text: 'Schlagen' },
  { klang: 'schach', text: 'Schach' },
  { klang: 'rochade', text: 'Rochade' },
  { klang: 'umwandlung', text: 'Umwandlung' },
  { klang: 'sieg', text: 'Gewonnen' },
  { klang: 'niederlage', text: 'Verloren' },
  { klang: 'richtig', text: 'Richtig' },
  { klang: 'falsch', text: 'Falsch' },
]

export function Mehr() {
  const ton = useEinstellung('ton')
  const haptik = useEinstellung('haptik')
  const brett = useEinstellung('brett')
  const ki = useEinstellung('ki')
  const engine = useEinstellung('engine')
  const coach = useEinstellung('coach')
  const [mitStumm] = useState(kannTrotzStumm)
  const [spuerbar] = useState(haptikArt)
  const [blatt, setBlatt] = useState<'sprache' | 'zeichen' | null>(null)
  return (
    <TabSeite titel="Mehr">
      <Ueberschrift>Coach</Ueberschrift>
      <Karte>
        <Zeile icon={Sparkles} titel="Erklärungen von Claude" text={ki.schluessel ? (ki.automatisch ? 'Schreibt nach jedem Zug' : 'Schreibt auf Knopfdruck') : 'Noch nicht eingerichtet'} wert={ki.schluessel ? modellZu(ki.modell).name : undefined} zu="/mehr/ki" />
        <Zeile icon={Cpu} titel="Stockfish" text={engine.netz === 'voll' ? 'Rechnet mit dem großen Netz' : 'Rechnet mit dem kleinen Netz'} wert={GRUENDLICH_TEXT[engine.gruendlichkeit]} zu="/mehr/stockfish" />
        <Zeile icon={MessageSquareText} titel="Sprache des Coachs" text={SPRACHEN[coach.sprache].text} wert={SPRACHEN[coach.sprache].titel} onClick={() => setBlatt('sprache')} />
        <Zeile icon={CircleQuestionMark} titel="Was bedeuten die Zeichen?" text="Vom brillanten Zug bis zum Patzer" onClick={() => setBlatt('zeichen')} />
      </Karte>

      <Ueberschrift>{spuerbar ? 'Ton und Vibration' : 'Ton'}</Ueberschrift>
      <Karte>
        {spuerbar && (
          <Schalter
            an={haptik.an}
            onChange={(an) => {
              aendere('haptik', { an })
              if (an) vibriere('zug')
            }}
            titel="Vibration"
            text={spuerbar === 'schalter'
              ? 'Du spürst, wenn du eine Figur nimmst und wo sie hin darf. Am iPhone muss dafür unter „Töne & Haptik“ die System-Haptik an sein'
              : 'Du spürst Züge, Schach und Fehler, auch wenn der Ton aus ist'}
          />
        )}
        <Schalter
          an={ton.an}
          onChange={(an) => {
            aendere('ton', { an })
            if (an) spiele('zug')
          }}
          titel="Töne"
          text="Beim Ziehen, Schlagen, Schach und am Ende einer Partie"
        />
        {mitStumm && (
          <Schalter
            an={ton.trotzStumm}
            onChange={(trotzStumm) => {
              aendere('ton', { trotzStumm })
              setzeTonSitzung()
              if (trotzStumm) spiele('zug')
            }}
            titel="Auch bei stummem iPhone"
            text="Sonst bleibt die App still, wenn der Stummschalter an ist"
          />
        )}
        {ton.an && (
          <div className="border-t-[0.5px] border-linie px-4 py-3">
            <h3 className="flex items-center gap-2 text-[13.5px] text-leise"><Volume2 aria-hidden="true" className="size-[17px]" />Zum Anhören antippen</h3>
            <div className="mt-2 flex flex-wrap gap-2">
              {HOERPROBEN.map(({ klang, text }) => (
                <button key={klang} type="button" onClick={() => spiele(klang)} className="min-h-10 rounded-full bg-karte-hoch px-3.5 text-[14.5px] hover:bg-[#464646] active:bg-[#505050]">{text}</button>
              ))}
            </div>
          </div>
        )}
      </Karte>

      <Ueberschrift>Brett</Ueberschrift>
      <Karte>
        <Schalter an={brett.zielfelder} onChange={(zielfelder) => aendere('brett', { zielfelder })} titel="Mögliche Züge zeigen" text="Punkte auf allen Feldern, die eine angetippte Figur erreicht" />
        <Schalter an={brett.koordinaten} onChange={(koordinaten) => aendere('brett', { koordinaten })} titel="Koordinaten" text="Buchstaben und Zahlen am Brettrand" />
      </Karte>

      <Ueberschrift>App</Ueberschrift>
      <Karte>
        {!laeuftAlsApp() && <Zeile icon={Smartphone} titel="Als App installieren" text="Eigenes Symbol, ganzer Bildschirm, läuft ohne Internet" zu="/mehr/installieren" />}
        <Zeile icon={Info} titel="Über Zentrum" text="Quellen, Lizenzen und Datenschutz" zu="/mehr/ueber" />
      </Karte>
      <Blatt titel="Sprache des Coachs" offen={blatt === 'sprache'} onZu={() => setBlatt(null)}>
        <Karte>
          <Auswahl
            name="Sprache des Coachs"
            wert={coach.sprache}
            onChange={(sprache) => aendere('coach', { sprache })}
            wahl={Object.entries(SPRACHEN).map(([wert, s]) => ({ wert: wert as typeof coach.sprache, ...s }))}
          />
        </Karte>
      </Blatt>
      <Zeichenerklaerung offen={blatt === 'zeichen'} onZu={() => setBlatt(null)} />
    </TabSeite>
  )
}
