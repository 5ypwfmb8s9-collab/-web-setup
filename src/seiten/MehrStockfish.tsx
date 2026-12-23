import { Trash2 } from 'lucide-react'
import { Auswahl, Knopf, Segmente } from '../bausteine/Bedienung'
import { Karte, Ueberschrift } from '../bausteine/Liste'
import { Unterseite } from '../bausteine/Rahmen'
import { brichAb, entferneNetz, ladeNetz, useNetz, waehleNetz } from '../engine/netzLader'
import type { Netz } from '../engine/netz'
import { GRUENDLICH_TEXT } from '../engine/stufen'
import { aendere, useEinstellung, type Einstellungen } from '../speicher/einstellungen'

type Gruendlichkeit = Einstellungen['engine']['gruendlichkeit']
const ZEIT: Record<Gruendlichkeit, string> = {
  schnell: 'Stockfish rechnet bis zu 4 Sekunden an jeder Stellung. Das schont den Akku.',
  normal: 'Stockfish rechnet bis zu 10 Sekunden an jeder Stellung.',
  gruendlich: 'Stockfish rechnet bis zu 25 Sekunden an jeder Stellung. Das braucht mehr Akku.',
}

export function MehrStockfish() {
  const engine = useEinstellung('engine')
  const netz = useNetz()
  const laedt = netz.anteil !== null
  return (
    <Unterseite titel="Stockfish" ziel="/mehr">
      <p className="text-[15.5px] leading-[22px]">Alle Vorschläge und Bewertungen des Coachs berechnet Stockfish in voller Stärke, egal gegen welche Stufe du spielst.</p>

      <Ueberschrift>Netz</Ueberschrift>
      <Karte>
        <Auswahl<Netz>
          name="Netz"
          wert={engine.netz}
          onChange={(wahl) => {
            if (wahl === 'voll' && !netz.da) void ladeNetz()
            else waehleNetz(wahl)
          }}
          wahl={[
            { wert: 'lite', titel: 'Kleines Netz', text: 'Schon dabei. Startet sofort und reicht für die meisten Stellungen.', rechts: '2 MB' },
            { wert: 'voll', titel: 'Großes Netz', text: netz.da ? 'Liegt auf deinem Gerät. Beurteilt schwierige Stellungen genauer.' : 'Beurteilt schwierige Stellungen genauer. Wird einmal geladen, am besten im WLAN.', rechts: '95 MB' },
          ]}
        />
      </Karte>
      {laedt ? (
        <div className="mt-3 flex items-center gap-3">
          <div className="flex-1">
            <div role="progressbar" aria-label="Großes Netz wird geladen" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((netz.anteil ?? 0) * 100)} className="h-1.5 overflow-hidden rounded-full bg-[#46331f]">
              <div className="h-full rounded-full bg-orange transition-[width] duration-200" style={{ width: `${(netz.anteil ?? 0) * 100}%` }} />
            </div>
            <p className="mt-1.5 text-[13.5px] leading-[18px] text-leise tabular-nums">{Math.round((netz.anteil ?? 0) * 95)} von 95 MB geladen. Du kannst inzwischen weiterspielen.</p>
          </div>
          <Knopf onClick={brichAb}>Abbrechen</Knopf>
        </div>
      ) : !netz.da && netz.da !== null ? (
        <Knopf art="haupt" className="mt-3 min-h-[50px] w-full" onClick={() => void ladeNetz()}>Großes Netz laden (95 MB)</Knopf>
      ) : netz.da && (
        <Knopf art="gefahr" className="mt-3 w-full" onClick={() => void entferneNetz()}><Trash2 aria-hidden="true" className="size-[18px]" />Großes Netz vom Gerät löschen</Knopf>
      )}
      {netz.fehler && <p role="alert" className="mt-2 text-[14.5px] leading-5 text-schlecht">{netz.fehler}</p>}

      <Ueberschrift>Gründlichkeit</Ueberschrift>
      <Segmente<Gruendlichkeit>
        name="Gründlichkeit"
        wert={engine.gruendlichkeit}
        onChange={(gruendlichkeit) => aendere('engine', { gruendlichkeit })}
        wahl={(Object.keys(GRUENDLICH_TEXT) as Gruendlichkeit[]).map((wert) => ({ wert, text: GRUENDLICH_TEXT[wert] }))}
      />
      <p className="mt-2 text-[14.5px] leading-5 text-leise">{ZEIT[engine.gruendlichkeit]} Erste Vorschläge siehst du schon nach etwa einer Sekunde, danach werden sie genauer.</p>
    </Unterseite>
  )
}
