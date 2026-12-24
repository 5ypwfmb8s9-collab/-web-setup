import { Trash2 } from 'lucide-react'
import { Auswahl, Knopf, Segmente } from '../bausteine/Bedienung'
import { Liste, Ueberschrift } from '../bausteine/Liste'
import { Unterseite } from '../bausteine/Rahmen'
import { brichAb, entferneNetz, ladeNetz, useNetz, waehleNetz } from '../engine/netzLader'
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
  const laedt = netz.anteil !== null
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
      {laedt ? (
        <div className="mt-3 flex items-center gap-3">
          <div className="flex-1">
            <div role="progressbar" aria-label="Große Fassung wird geladen" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((netz.anteil ?? 0) * 100)} className="h-1.5 overflow-hidden rounded-full bg-karte-hoch">
              <div className="h-full rounded-full bg-weg transition-[width] duration-200" style={{ width: `${(netz.anteil ?? 0) * 100}%` }} />
            </div>
            <p className="mt-1.5 text-[13.5px] leading-[18px] text-leise tabular-nums">{Math.round((netz.anteil ?? 0) * 95)} von 95 MB geladen. Du kannst inzwischen weiterspielen.</p>
          </div>
          <Knopf onClick={brichAb}>Abbrechen</Knopf>
        </div>
      ) : !netz.da && netz.da !== null ? (
        <Knopf art="haupt" className="mt-3 min-h-[50px] w-full" onClick={() => void ladeNetz()}>Große Fassung laden (95 MB)</Knopf>
      ) : netz.da && (
        <Knopf art="gefahr" className="mt-3 w-full" onClick={() => void entferneNetz()}><Trash2 aria-hidden="true" className="size-[18px]" />Große Fassung löschen</Knopf>
      )}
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
