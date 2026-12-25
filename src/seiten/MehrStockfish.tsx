import { useEffect, useState } from 'react'
import { Trash2, X } from 'lucide-react'
import { Auswahl, Knopf, Segmente } from '../bausteine/Bedienung'
import { Halteknopf } from '../bausteine/Halten'
import { Liste, Ueberschrift } from '../bausteine/Liste'
import { Unterseite } from '../bausteine/Rahmen'
import { brichAb, entferneNetz, ladeNetz, useNetz, waehleNetz } from '../engine/netzLader'
import { Tipphaptik } from '../haptik/Tipphaptik'
import type { Netz } from '../engine/netz'
import { GRUENDLICH_TEXT } from '../engine/stufen'
import { aendere, useEinstellung, type Einstellungen } from '../speicher/einstellungen'

type Gruendlichkeit = Einstellungen['engine']['gruendlichkeit']
const ZEIT: Record<Gruendlichkeit, string> = {
  schnell: 'Etwa 1 Sekunde je Stellung. Das schont den Akku am meisten.',
  normal: 'Meist 1 bis 2 Sekunden je Stellung. Stockfish hört auf, sobald der beste Zug feststeht.',
  gruendlich: 'Bis zu 8 Sekunden je Stellung. Dabei kann das Handy warm werden.',
}

export function MehrStockfish() {
  const engine = useEinstellung('engine')
  const netz = useNetz()
  return (
    <Unterseite titel="Stockfish" ziel="/mehr">
      <p className="text-[16px] leading-[22px]">Der Coach rechnet immer in voller Stärke, egal gegen welche Stufe du spielst.</p>

      <Ueberschrift>Fassung</Ueberschrift>
      <Liste>
        <Auswahl<Netz>
          name="Fassung"
          wert={engine.netz}
          onChange={(wahl) => {
            if (wahl === 'voll' && !netz.da) void ladeNetz()
            else waehleNetz(wahl)
          }}
          wahl={[
            { wert: 'lite', titel: 'Kleine Fassung', text: 'Schon dabei und meistens genau genug.', rechts: '2 MB' },
            { wert: 'voll', titel: 'Große Fassung', text: netz.da ? 'Liegt auf deinem Gerät. In schwierigen Stellungen genauer.' : 'In schwierigen Stellungen genauer. Lade sie am besten im WLAN.', rechts: '95 MB' },
          ]}
        />
      </Liste>
      <Netzknopf anteil={netz.anteil} da={netz.da} />
      {netz.fehler && <p role="alert" className="mt-2 text-[14.5px] leading-5 text-schlecht">{netz.fehler}</p>}

      <Ueberschrift>Rechenzeit</Ueberschrift>
      <Segmente<Gruendlichkeit>
        name="Rechenzeit"
        wert={engine.gruendlichkeit}
        onChange={(gruendlichkeit) => aendere('engine', { gruendlichkeit })}
        wahl={(Object.keys(GRUENDLICH_TEXT) as Gruendlichkeit[]).map((wert) => ({ wert, text: GRUENDLICH_TEXT[wert] }))}
      />
      <p className="mt-2 text-[14.5px] leading-5 text-leise">{ZEIT[engine.gruendlichkeit]}</p>
    </Unterseite>
  )
}

/** So lange steht nach dem Laden der Haken da, bevor der Knopf zum Löschen kommt. */
const HAKEN_MS = 1500

/**
 * Ein Knopf für den ganzen Weg der großen Fassung: Er lädt sie, wird dabei selbst zum Balken, endet mit einem Haken
 * und bietet danach das Löschen an.
 */
function Netzknopf({ anteil, da }: { anteil: number | null; da: boolean | null }) {
  const laedt = anteil !== null
  const [lud, setLud] = useState(laedt)
  /** Der Balken entsteht gerade aus dem Knopf. Wer später dazukommt, sieht ihn schon fertig. */
  const [neu, setNeu] = useState(false)
  const [geschafft, setGeschafft] = useState(false)
  if (laedt !== lud) {
    setLud(laedt)
    setNeu(laedt)
    setGeschafft(!laedt && da === true)
  }
  useEffect(() => {
    if (!geschafft) return
    const t = setTimeout(() => setGeschafft(false), HAKEN_MS)
    return () => clearTimeout(t)
  }, [geschafft])

  if (laedt || geschafft) {
    const stand = anteil ?? 1
    const beschriftung = geschafft ? (
      <>
        <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6"><path d="M5 12.5 10 17.5 19.5 7" pathLength="1" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" className="haken" /></svg>
        Geladen
      </>
    ) : `${Math.round(stand * 95)} von 95 MB`
    const lage = 'absolute inset-0 flex items-center justify-center gap-2 text-[16.5px] font-semibold tabular-nums'
    return (
      <div className="mt-3">
        <div className="relative h-[50px] translate-y-[2px] overflow-hidden rounded-[10px] bg-karte">
          {laedt && <div role="progressbar" aria-label="Große Fassung wird geladen" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(stand * 100)} className="absolute inset-0" />}
          <span className={lage}>{beschriftung}</span>
          <span aria-hidden="true" data-neu={neu ? '' : undefined} className={`ladefuellung bg-text text-tinte ${lage}`} style={{ clipPath: `inset(0 ${((1 - stand) * 100).toFixed(1)}% 0 0)` }}>{beschriftung}</span>
          {laedt && (
            <button type="button" aria-label="Abbrechen" onClick={brichAb} className={`absolute inset-y-0 right-0 flex w-[50px] items-center justify-center rounded-[10px] -outline-offset-3 transition-colors ${stand > 0.93 ? 'text-tinte' : 'text-leise hover:text-text'}`}>
              <X aria-hidden="true" className="size-[22px]" />
              <Tipphaptik />
            </button>
          )}
        </div>
        <p className="mt-2 text-[14.5px] leading-5 text-leise">{geschafft ? 'Der Coach rechnet ab jetzt damit.' : 'Du kannst inzwischen weiterspielen.'}</p>
      </div>
    )
  }
  if (da === null) return null
  return da ? <Halteknopf className="mt-3 w-full" onFertig={() => void entferneNetz()}><Trash2 aria-hidden="true" className="size-[18px]" />Große Fassung löschen</Halteknopf>
    : <Knopf art="haupt" className="mt-3 min-h-[50px] w-full" onClick={() => void ladeNetz()}>Große Fassung laden (95 MB)</Knopf>
}
