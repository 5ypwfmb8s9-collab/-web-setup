import { useState, type FormEvent } from 'react'
import { CircleCheck, Eye, EyeOff } from 'lucide-react'
import { Auswahl, Knopf, Schalter } from '../bausteine/Bedienung'
import { Denkpunkte } from '../bausteine/Denkpunkte'
import { Liste, Ueberschrift } from '../bausteine/Liste'
import { Unterseite } from '../bausteine/Rahmen'
import { FEHLER_TEXT, pruefeSchluessel, type KiFehler } from '../ki/claude'
import { MODELLE } from '../ki/modelle'
import { hebeSperreAuf } from '../ki/useKiText'
import { aendere, einstellung, useEinstellung, type KiModellId } from '../speicher/einstellungen'

export function MehrKi() {
  const ki = useEinstellung('ki')
  const verbrauch = useEinstellung('kiVerbrauch')
  const [fehler, setFehler] = useState<KiFehler | null>(null)

  async function waehle(modell: KiModellId) {
    aendere('ki', { modell })
    setFehler(null)
    if (!ki.schluessel) return
    const ergebnis = await pruefeSchluessel(ki.schluessel, modell)
    // Zählt nur, wenn inzwischen nicht schon ein anderes Modell gewählt ist.
    if (einstellung('ki').modell !== modell) return
    if (ergebnis === null) hebeSperreAuf()
    else if (ergebnis !== 'offline') setFehler(ergebnis)
  }

  return (
    <Unterseite titel="Erklärungen von Claude" ziel="/mehr">
      <p className="mb-2.5 text-[15.5px] leading-[22px]"><b className="font-semibold">Du brauchst das nicht.</b> Der Coach der App ist kostenlos, läuft auf deinem Gerät und erklärt jeden Zug aus der Rechnung von Stockfish, auch ohne Internet. Hier geht es um einen freiwilligen Zusatz, den Anthropic dir berechnet.</p>
      <p className="text-[15.5px] leading-[22px]">Claude ist die KI von Anthropic. Sie erklärt dir in eigenen Worten, warum ein Zug gut oder schwach war, was der Gegner vorhat und wie es weitergeht. Gerechnet wird weiter mit Stockfish. Jeder Satz wird mit der Stellung verglichen, bevor du ihn siehst.</p>

      {ki.schluessel ? <Gespeichert /> : <Eingabe />}

      <Ueberschrift>Modell</Ueberschrift>
      <Liste>
        <Auswahl
          name="Modell"
          wert={ki.modell}
          onChange={(m) => void waehle(m)}
          wahl={MODELLE.map((m) => ({ wert: m.id, titel: m.name, text: m.text, rechts: m.partie }))}
        />
      </Liste>
      {fehler && <p role="alert" className="mt-2 text-[14.5px] leading-5 text-schlecht">{FEHLER_TEXT[fehler]}</p>}
      <p className="mt-2 text-[13.5px] leading-[18px] text-leise">Rechts steht, was eine Partie mit 40 Zügen ungefähr kostet, wenn Claude jeden Zug erklärt. Anthropic rechnet nach Textmenge ab.</p>

      <Liste className="mt-6">
        <Schalter an={ki.automatisch} onChange={(automatisch) => aendere('ki', { automatisch })} titel="Automatisch erklären" text="Aus: Claude schreibt nur, wenn du auf „Von Claude erklären lassen“ tippst" />
      </Liste>

      {verbrauch.texte > 0 && (
        <p className="mt-3 text-[14.5px] leading-5">
          Bisher {verbrauch.texte === 1 ? 'ein Text' : `${verbrauch.texte} Texte`} für {betrag(verbrauch.dollar)}.
          {' '}
          <button type="button" className="min-h-8 text-weg" onClick={() => aendere('kiVerbrauch', { texte: 0, dollar: 0 })}>Zähler zurücksetzen</button>
        </p>
      )}

      <Ueberschrift>Was gesendet wird</Ueberschrift>
      <p className="text-[14.5px] leading-5 text-leise">Die Züge der Partie, die Stellung und die Werte von Stockfish. Dein Name oder andere Angaben zu dir sind nicht dabei. Der Schlüssel liegt nur auf diesem Gerät und geht nur an Anthropic. Opus 5.6 setzt voraus, dass Anthropic die Anfragen 30 Tage speichern darf. Lehnen Opus oder Sonnet eine Anfrage ab, springt ein anderes Claude-Modell ein.</p>
    </Unterseite>
  )
}

function betrag(dollar: number): string {
  if (dollar < 0.01) return 'weniger als 0,01 $'
  return `etwa ${dollar.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} $`
}

function Gespeichert() {
  const { schluessel } = useEinstellung('ki')
  return (
    <div className="mt-4 flex items-center gap-3 rounded-[10px] bg-karte py-2 pr-2 pl-4">
      <CircleCheck aria-hidden="true" className="size-6 shrink-0 text-gut" />
      <p className="flex-1 text-[15.5px] leading-[20px]">Eingerichtet
        <span className="block text-[13.5px] leading-[18px] text-leise">Schlüssel endet auf {schluessel.slice(-4)}</span>
      </p>
      <Knopf art="gefahr" onClick={() => aendere('ki', { schluessel: '', hinweisWeg: false })}>Entfernen</Knopf>
    </div>
  )
}

function Eingabe() {
  const ki = useEinstellung('ki')
  const [wert, setWert] = useState('')
  const [sichtbar, setSichtbar] = useState(false)
  const [prueft, setPrueft] = useState(false)
  const [fehler, setFehler] = useState<string | null>(null)

  async function speichere(e: FormEvent) {
    e.preventDefault()
    const schluessel = wert.trim()
    // Schon hier prüfen, damit nichts anderes aus Versehen verschickt wird.
    if (!/^sk-ant-[\w-]{8,}$/.test(schluessel)) {
      setFehler('Das ist kein API-Schlüssel von Anthropic. Er beginnt mit „sk-ant-“.')
      return
    }
    setFehler(null)
    setPrueft(true)
    const ergebnis = await pruefeSchluessel(schluessel, ki.modell)
    setPrueft(false)
    // Der Schlüssel gilt, nur dieses Modell passt nicht zum Konto. Das lässt sich gleich darunter ändern.
    if (ergebnis && ergebnis !== 'zugriff' && ergebnis !== 'aufbewahrung') {
      setFehler(ergebnis === 'schluessel' ? 'Anthropic kennt diesen Schlüssel nicht. Kopiere ihn noch einmal vollständig.' : FEHLER_TEXT[ergebnis])
      return
    }
    hebeSperreAuf()
    aendere('ki', { schluessel })
    void navigator.storage?.persist?.().catch(() => undefined)
  }

  return (
    <>
      <Ueberschrift>So richtest du es ein</Ueberschrift>
      <ol className="flex flex-col gap-1.5 pl-5 text-[15px] leading-[21px] [list-style:decimal] marker:text-leise">
        <li>Öffne die <a href="https://platform.claude.com/" target="_blank" rel="noopener noreferrer" className="text-weg underline underline-offset-2">Claude Console</a> und melde dich an. Das ist ein eigenes Konto, ein Claude-Abo reicht dafür nicht.</li>
        <li>Lade etwas Guthaben auf und setz ein Ausgabenlimit für den Monat.</li>
        <li>Erstell einen API-Schlüssel und füge ihn hier ein.</li>
      </ol>
      <form onSubmit={(e) => void speichere(e)} className="mt-4">
        <label htmlFor="ki-schluessel" className="block text-[14px] text-leise">API-Schlüssel</label>
        <div className="relative mt-1.5">
          <input
            id="ki-schluessel"
            type={sichtbar ? 'text' : 'password'}
            value={wert}
            onChange={(e) => { setWert(e.target.value); setFehler(null) }}
            placeholder="sk-ant-…"
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            aria-invalid={fehler !== null}
            aria-describedby={fehler ? 'ki-fehler' : undefined}
            className="h-[52px] w-full rounded-[10px] border border-matt bg-grund pr-12 pl-4 text-[16px] placeholder:text-matt"
          />
          <button type="button" aria-label={sichtbar ? 'Schlüssel verbergen' : 'Schlüssel anzeigen'} onClick={() => setSichtbar(!sichtbar)} className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-leise">
            {sichtbar ? <EyeOff aria-hidden="true" className="size-5" /> : <Eye aria-hidden="true" className="size-5" />}
          </button>
        </div>
        {fehler && <p id="ki-fehler" role="alert" className="mt-2 text-[14.5px] leading-5 text-schlecht">{fehler}</p>}
        <Knopf type="submit" art="haupt" disabled={prueft || wert.trim() === ''} className="mt-3 min-h-[50px] w-full">
          {prueft ? <>Schlüssel wird geprüft<Denkpunkte /></> : 'Schlüssel prüfen und speichern'}
        </Knopf>
      </form>
    </>
  )
}
