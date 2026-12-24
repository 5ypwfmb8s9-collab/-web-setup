import { useState, useSyncExternalStore } from 'react'
import { Copy, Flag, Maximize, Minimize, Plus, RotateCcw, Share, Undo2 } from 'lucide-react'
import { Blatt, Schalter } from '../bausteine/Bedienung'
import { Liste, Zeile } from '../bausteine/Liste'
import { stufeZu } from '../engine/stufen'
import { erstellePgn } from '../game/pgn'
import { haptikArt } from '../haptik/haptik'
import { gehe } from '../navigation'
import { aendere, useEinstellung } from '../speicher/einstellungen'
import { spiele } from '../ton/ton'
import { partie } from './laufend'
import type { PartieZustand } from './steuerung'
import { kannTeilen, kopiere, teileDatei } from './teilen'

function beobachteVollbild(f: () => void) {
  document.addEventListener('fullscreenchange', f)
  return () => document.removeEventListener('fullscreenchange', f)
}

export function PartieMenue({ z, offen, onZu }: { z: PartieZustand; offen: boolean; onZu: () => void }) {
  const ton = useEinstellung('ton')
  const haptik = useEinstellung('haptik')
  const vollbild = useSyncExternalStore(beobachteVollbild, () => document.fullscreenElement !== null)
  /** Was die Partie beendet, braucht ein zweites Tippen. */
  const [sicher, setSicher] = useState<'neustart' | 'aufgeben' | null>(null)
  const [meldung, setMeldung] = useState<string | null>(null)
  const gespielt = z.zuege.length > 0 && !z.ende
  const stufe = stufeZu(z.stufe)
  const teilen = kannTeilen() ? 'Partie teilen' : 'Partie als Datei speichern'

  function schliesse() {
    setSicher(null)
    setMeldung(null)
    onZu()
  }
  function frage(was: 'neustart' | 'aufgeben', tue: () => void) {
    if (gespielt && sicher !== was) {
      setSicher(was)
      return
    }
    schliesse()
    tue()
  }
  const pgn = () => erstellePgn(z.zuege, { stufe: stufe.name, datum: new Date(z.beginn), farbe: z.farbe, aufgegeben: z.ende?.text.includes('aufgegeben') ?? false })

  return (
    <Blatt titel="Partie" offen={offen} onZu={schliesse}>
      <Liste>
        <Schalter an={z.lernmodus} onChange={(an) => { partie.setzeLernmodus(an); aendere('spiel', { lernmodus: an }) }} titel="Lernmodus" text="Vor jedem Zug eine kurze Frage" />
        <Schalter an={ton.an} onChange={(an) => aendere('ton', { an })} titel="Töne" />
        {haptikArt() && <Schalter an={haptik.an} onChange={(an) => aendere('haptik', { an })} titel="Vibration" />}
      </Liste>
      <Liste className="mt-3">
        {z.ende && partie.kannZurueck && <Zeile icon={Undo2} titel="Letzten Zug zurücknehmen" pfeil={false} onClick={() => { schliesse(); partie.zurueck() }} />}
        <Zeile icon={RotateCcw} titel={sicher === 'neustart' ? 'Noch einmal tippen: Partie verwerfen' : 'Neustart'} text={z.start.length > 0 ? 'Mit derselben Eröffnung' : 'Mit gleicher Stärke und Farbe'} pfeil={false} onClick={() => frage('neustart', () => { partie.neustart(); spiele('start') })} />
        <Zeile icon={Plus} titel="Neue Partie" text="Stärke und Farbe wählen" onClick={() => { schliesse(); gehe('/partie/neu') }} />
        {!z.ende && <Zeile icon={Flag} titel={sicher === 'aufgeben' ? 'Noch einmal tippen: aufgeben' : 'Aufgeben'} pfeil={false} onClick={() => frage('aufgeben', () => partie.aufgeben())} />}
      </Liste>
      {z.zuege.length > 0 && (
        <Liste className="mt-3">
          <Zeile icon={Copy} titel="Züge kopieren" text="Zum Einfügen in andere Schach-Apps" pfeil={false} onClick={() => void kopiere(pgn()).then((ok) => setMeldung(ok ? 'Die Züge sind kopiert.' : `Kopieren ist hier nicht erlaubt. Nimm „${teilen}“.`))} />
          <Zeile icon={Share} titel={teilen} pfeil={false} onClick={() => void teileDatei('zentrum-partie.pgn', pgn()).then((r) => setMeldung(r === 'abgebrochen' ? null : r === 'geteilt' ? 'Die Datei ist geteilt.' : 'Die Datei ist gespeichert.'))} />
        </Liste>
      )}
      {document.fullscreenEnabled && (
        <Liste className="mt-3">
          <Zeile
            icon={vollbild ? Minimize : Maximize}
            titel={vollbild ? 'Vollbild beenden' : 'Vollbild'}
            pfeil={false}
            onClick={() => void (vollbild ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => setMeldung('Der Browser erlaubt hier kein Vollbild.'))}
          />
        </Liste>
      )}
      <p role="status" className="mt-3 min-h-5 text-center text-[14px] text-leise">{meldung}</p>
    </Blatt>
  )
}
