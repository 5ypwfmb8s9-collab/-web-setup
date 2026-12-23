import { useMemo } from 'react'
import { Pause, Play } from 'lucide-react'
import { Chess, type Color, type Move } from 'chess.js'
import { LinienRaster, ZugBild } from '../bausteine/LinienRaster'
import { erklaereFolgezug, merkmale, plan } from '../coach/folge'
import { zugInWorten } from '../game/notation'
import type { PlanText } from '../ki/auftrag'
import { KiFuss } from '../ki/KiFuss'
import type { KiStand } from '../ki/useKiText'
import { wertText, type Ideen } from './ideen'

/**
 * Bis zu drei Ideen von Stockfish. Zu jeder Idee: der Plan in einem Satz, die nächsten fünf Züge
 * als Tabelle und zu jedem Zug eine Erklärung. Antippen spielt den Zug auf dem Brett.
 */
export function NaechsteZuege({ ideen: { ideen, hinweis }, gewaehlt, onIdee, schritt, onSchritt, ich, vorzug, laeuft, onAbspielen, ki }: {
  ideen: Ideen
  gewaehlt: number
  onIdee: (i: number) => void
  schritt: number
  onSchritt: (n: number) => void
  ich: Color
  vorzug: Move | undefined
  laeuft: boolean
  onAbspielen: () => void
  /** Text von Claude zu genau diesen Ideen. Was darin fehlt, kommt aus der eigenen Berechnung. */
  ki: KiStand<PlanText>
}) {
  const idee = ideen[gewaehlt]
  const planText = useMemo(() => plan(idee.folge, idee.zeile, ich, vorzug), [idee, ich, vorzug])
  const lage = useMemo(() => merkmale(new Chess(idee.folge[0].vorher), ich), [idee, ich])
  const index = Math.max(0, schritt - 1)
  const erklaerung = useMemo(() => erklaereFolgezug(idee.folge, index, vorzug), [idee, index, vorzug])
  const aktiv = idee.folge[index]
  const kiPlan = gewaehlt === 0 ? ki.text?.plan : ki.text?.andere[gewaehlt]
  const kiZug = gewaehlt === 0 ? ki.text?.zuege[index] : undefined

  return (
    <div className="flex flex-col gap-2.5">
      {ideen.length > 1 && (
        <div role="radiogroup" aria-label="Idee wählen" className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${ideen.length}, minmax(0, 1fr))` }}>
          {ideen.map((x, i) => (
            <button
              key={x.folge[0].uci}
              type="button"
              role="radio"
              aria-checked={i === gewaehlt}
              aria-label={`${i === 0 ? 'Beste Idee' : `${i + 1}. Idee`}: ${zugInWorten(x.folge[0].zug)}, ${wertText(x.zeile)}`}
              onClick={() => onIdee(i)}
              className={`flex min-h-10 items-center justify-center gap-2 rounded-[10px] px-1.5 text-[15px] font-medium transition-colors ${i === gewaehlt ? 'bg-karte-hoch text-white shadow-[inset_0_0_0_1.5px_var(--color-orange)]' : 'bg-karte text-[#d0d0d0] hover:bg-karte-hoch'}`}
            >
              <ZugBild san={x.folge[0].san} farbe={x.folge[0].farbe} />
              <span className="text-[12.5px] font-normal text-leise tabular-nums">{x.zeile.matt !== undefined ? `Matt ${Math.abs(x.zeile.matt)}` : wertText(x.zeile)}</span>
            </button>
          ))}
        </div>
      )}
      <p key={kiPlan ? 'ki' : 'app'} className={`text-[15.5px] leading-[21px] ${kiPlan ? 'ki-text' : ''}`}>
        <b className="font-semibold">Dein Plan: </b>{kiPlan ?? <>{planText}{hinweis && ` ${hinweis}`}</>}
      </p>
      <LinienRaster folge={idee.folge} ich={ich} schritt={schritt} onSchritt={onSchritt} />
      <div className="flex items-start gap-3">
        <p className="min-h-[42px] flex-1 text-[15px] leading-[21px] text-[#d0d0d0]" aria-live="polite">
          <b className="font-semibold text-text">{zugInWorten(aktiv.zug)}. </b>
          {kiZug ?? erklaerung}
        </p>
        <button type="button" onClick={onAbspielen} className="flex min-h-10 shrink-0 items-center gap-1.5 rounded-[10px] bg-karte px-3 text-[14px] text-orange hover:bg-karte-hoch">
          {laeuft ? <Pause aria-hidden="true" className="size-[17px]" fill="currentColor" /> : <Play aria-hidden="true" className="size-[17px]" fill="currentColor" />}
          {laeuft ? 'Anhalten' : 'Abspielen'}
        </button>
      </div>
      {(ki.text?.achtung || lage.length > 0) && <p className="text-[15px] leading-[21px]"><b className="font-semibold">Achte darauf: </b>{ki.text?.achtung ?? lage.join(' ')}</p>}
      {ki.phase !== 'aus' && <div className="-mt-2.5"><KiFuss stand={ki} knopf="Plan von Claude erklären lassen" /></div>}
    </div>
  )
}
