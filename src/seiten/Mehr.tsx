import { useState } from 'react'
import { CircleQuestionMark, Cpu, Info, Luggage, MessageSquareText, Smartphone, Sparkles } from 'lucide-react'
import { Auswahl, Blatt, Knopf, Schalter } from '../bausteine/Bedienung'
import { Liste, Ueberschrift, Zeile } from '../bausteine/Liste'
import { Unterseite } from '../bausteine/Rahmen'
import { SPRACHEN } from '../coach/niveau'
import { haptikArt, vibriere } from '../haptik/haptik'
import { laeuftAlsApp } from '../installieren'
import { Zeichenerklaerung } from '../partie/Zeichenerklaerung'
import { aendere, useEinstellung } from '../speicher/einstellungen'
import { KLANGARTEN, type Klangart } from '../ton/figuren'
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

/** Einstellungen. Sie liegen im Profil hinter dem Zahnrad. */
export function Mehr() {
  const ton = useEinstellung('ton')
  const haptik = useEinstellung('haptik')
  const brett = useEinstellung('brett')
  const ki = useEinstellung('ki')
  const coach = useEinstellung('coach')
  const [mitStumm] = useState(kannTrotzStumm)
  const [spuerbar] = useState(haptikArt)
  const [blatt, setBlatt] = useState<'sprache' | 'zeichen' | 'klang' | null>(null)
  const zu = () => setBlatt(null)
  return (
    <Unterseite titel="Einstellungen" ziel="/fortschritt">
      <Ueberschrift>Coach</Ueberschrift>
      <Liste>
        <Zeile icon={MessageSquareText} titel="Sprache des Coachs" wert={SPRACHEN[coach.sprache].titel} onClick={() => setBlatt('sprache')} />
        <Zeile icon={CircleQuestionMark} titel="Was bedeuten die Zeichen?" onClick={() => setBlatt('zeichen')} />
        <Zeile icon={Cpu} titel="Stockfish" text="Wie genau der Coach rechnet" zu="/mehr/stockfish" />
        <Zeile icon={Sparkles} titel="Erklärungen von Claude" text={ki.schluessel ? undefined : 'Freiwillig, kostet Geld'} wert={ki.schluessel ? 'An' : undefined} zu="/mehr/ki" />
      </Liste>

      <Ueberschrift>{spuerbar ? 'Ton und Vibration' : 'Ton'}</Ueberschrift>
      <Liste>
        <Schalter
          an={ton.an}
          onChange={(an) => {
            aendere('ton', { an })
            if (an) spiele('zug')
          }}
          titel="Töne"
        />
        {mitStumm && ton.an && (
          <Schalter
            an={ton.trotzStumm}
            onChange={(trotzStumm) => {
              aendere('ton', { trotzStumm })
              setzeTonSitzung()
              if (trotzStumm) spiele('zug')
            }}
            titel="Auch bei stummem iPhone"
          />
        )}
        {ton.an && <Zeile titel="Klang der Figuren" wert={KLANGARTEN[ton.klang]} onClick={() => setBlatt('klang')} />}
        {spuerbar && (
          <Schalter
            an={haptik.an}
            onChange={(an) => {
              aendere('haptik', { an })
              if (an) vibriere('zug')
            }}
            titel="Vibration"
            text={spuerbar === 'schalter' ? 'Spürst du nichts? Dann schalte am iPhone unter „Töne & Haptik“ die System-Haptik ein.' : undefined}
          />
        )}
      </Liste>

      <Ueberschrift>Brett</Ueberschrift>
      <Liste>
        <Schalter an={brett.zielfelder} onChange={(zielfelder) => aendere('brett', { zielfelder })} titel="Mögliche Züge zeigen" />
        <Schalter an={brett.koordinaten} onChange={(koordinaten) => aendere('brett', { koordinaten })} titel="Buchstaben und Zahlen am Rand" />
        <Schalter an={brett.zentrum} onChange={(zentrum) => aendere('brett', { zentrum })} titel="Zentrum einrahmen" text="Die wichtigsten Felder: e4, d4, e5 und d5" />
      </Liste>

      <Ueberschrift>App</Ueberschrift>
      <Liste>
        {!laeuftAlsApp() && <Zeile icon={Smartphone} titel="Als App installieren" text="Eigenes Symbol, läuft auch ohne Internet" zu="/mehr/installieren" />}
        <Zeile icon={Luggage} titel="Fortschritt mitnehmen" text="Nur nötig, wenn du das Handy wechselst" zu="/mehr/sicherung" />
        <Zeile icon={Info} titel="Über Zentrum" text="Datenschutz, Quellen und Lizenzen" zu="/mehr/ueber" />
      </Liste>

      <Blatt titel="Sprache des Coachs" offen={blatt === 'sprache'} onZu={zu}>
        <Liste>
          <Auswahl
            name="Sprache des Coachs"
            wert={coach.sprache}
            onChange={(sprache) => aendere('coach', { sprache })}
            wahl={Object.entries(SPRACHEN).map(([wert, s]) => ({ wert: wert as typeof coach.sprache, ...s }))}
          />
        </Liste>
      </Blatt>
      <Blatt titel="Klang der Figuren" offen={blatt === 'klang'} onZu={zu}>
        <Liste>
          <Auswahl
            name="Klang der Figuren"
            wert={ton.klang}
            onChange={(klang) => {
              aendere('ton', { klang })
              spiele('zug')
            }}
            wahl={Object.entries(KLANGARTEN).map(([wert, titel]) => ({ wert: wert as Klangart, titel }))}
            immer
          />
        </Liste>
        <Ueberschrift>Anhören</Ueberschrift>
        <div className="grid grid-cols-3 gap-2">
          {HOERPROBEN.map(({ klang, text }) => <Knopf key={klang} onClick={() => spiele(klang)} className="px-1">{text}</Knopf>)}
        </div>
      </Blatt>
      <Zeichenerklaerung offen={blatt === 'zeichen'} onZu={zu} />
    </Unterseite>
  )
}
