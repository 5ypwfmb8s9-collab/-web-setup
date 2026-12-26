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
import { KLANGARTEN } from '../ton/figuren'
import type { Klang } from '../ton/klang'
import { SIGNALARTEN } from '../ton/signale'
import { kannTrotzStumm, setzeTonSitzung, spiele } from '../ton/ton'

type Probe = [klang: Klang, text: string]
const FIGUREN: Probe[] = [['zug', 'Zug'], ['schlagen', 'Schlagen'], ['schach', 'Schach'], ['rochade', 'Rochade'], ['umwandlung', 'Umwandlung']]
const SIGNALE: Probe[] = [['richtig', 'Richtig'], ['falsch', 'Falsch'], ['geschafft', 'Gelöst'], ['sieg', 'Gewonnen'], ['niederlage', 'Verloren'], ['remis', 'Remis']]

/** Einen Klang wählen. Jedes Tippen ist sofort zu hören. */
function Klangwahl<T extends string>({ titel, offen, onZu, wert, arten, onWahl, proben }: {
  titel: string
  offen: boolean
  onZu: () => void
  wert: T
  arten: Record<T, string>
  onWahl: (art: T) => void
  proben: Probe[]
}) {
  return (
    <Blatt titel={titel} offen={offen} onZu={onZu}>
      <Liste>
        <Auswahl name={titel} wert={wert} onChange={onWahl} wahl={(Object.keys(arten) as T[]).map((art) => ({ wert: art, titel: arten[art] }))} immer />
      </Liste>
      <Ueberschrift>Anhören</Ueberschrift>
      <div className="grid grid-cols-3 gap-2">
        {proben.map(([klang, text]) => <Knopf key={klang} onClick={() => spiele(klang)} className="px-1">{text}</Knopf>)}
      </div>
    </Blatt>
  )
}

/** Einstellungen. Sie liegen im Profil hinter dem Zahnrad. */
export function Mehr() {
  const ton = useEinstellung('ton')
  const haptik = useEinstellung('haptik')
  const brett = useEinstellung('brett')
  const ki = useEinstellung('ki')
  const coach = useEinstellung('coach')
  const [mitStumm] = useState(kannTrotzStumm)
  const [spuerbar] = useState(haptikArt)
  const [blatt, setBlatt] = useState<'sprache' | 'zeichen' | 'figuren' | 'signale' | null>(null)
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
            text="Hält dafür Videos und Musik aus anderen Apps an"
          />
        )}
        {ton.an && <Zeile titel="Klang der Figuren" wert={KLANGARTEN[ton.klang]} onClick={() => setBlatt('figuren')} />}
        {ton.an && <Zeile titel="Klang der Signale" text="Richtig, falsch, gewonnen, verloren" wert={SIGNALARTEN[ton.signale]} onClick={() => setBlatt('signale')} />}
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
      <Klangwahl
        titel="Klang der Figuren"
        offen={blatt === 'figuren'}
        onZu={zu}
        wert={ton.klang}
        arten={KLANGARTEN}
        onWahl={(klang) => {
          aendere('ton', { klang })
          spiele('zug')
        }}
        proben={FIGUREN}
      />
      <Klangwahl
        titel="Klang der Signale"
        offen={blatt === 'signale'}
        onZu={zu}
        wert={ton.signale}
        arten={SIGNALARTEN}
        onWahl={(signale) => {
          aendere('ton', { signale })
          spiele('geschafft')
        }}
        proben={SIGNALE}
      />
      <Zeichenerklaerung offen={blatt === 'zeichen'} onZu={zu} />
    </Unterseite>
  )
}
