import { Sparkles } from 'lucide-react'
import { Denkpunkte } from '../bausteine/Denkpunkte'
import { Verweis } from '../bausteine/Verweis'
import { Tipphaptik } from '../haptik/Tipphaptik'
import { BRAUCHT_EINSTELLUNG, FEHLER_TEXT } from './claude'
import type { KiStand } from './useKiText'

/** Sagt unter dem Text, von wem er stammt, und was los ist, wenn keiner kommt. */
export function KiFuss({ stand, knopf = 'Von Claude erklären lassen' }: { stand: KiStand<unknown>; knopf?: string }) {
  const { phase, fehler, verworfen, starte } = stand
  if (phase === 'aus' || phase === 'wartet') return null
  return (
    <div className="mt-3 flex min-h-9 items-center gap-2 text-[14.5px] leading-[18px] text-leise" aria-live="polite" data-ki={phase}>
      {phase === 'bereit' ? (
        <button type="button" onClick={starte} className="flex min-h-9 items-center gap-2 text-[15.5px] text-weg"><Sparkles aria-hidden="true" className="size-[17px]" />{knopf}<Tipphaptik /></button>
      ) : phase === 'schreibt' ? (
        <><Sparkles aria-hidden="true" className="size-4 shrink-0 text-weg" /><span>Claude schreibt</span><Denkpunkte /></>
      ) : phase === 'fertig' ? (
        <><Sparkles aria-hidden="true" className="size-4 shrink-0 text-weg" /><span>{verworfen === 0 ? 'Erklärt von Claude, berechnet von Stockfish' : 'Erklärt von Claude. Was nicht zur Stellung passte, wurde ersetzt.'}</span></>
      ) : fehler && (
        <>
          <span className="flex-1">{FEHLER_TEXT[fehler]}</span>
          {BRAUCHT_EINSTELLUNG.has(fehler)
            ? <Verweis zu="/mehr/ki" className="flex min-h-9 shrink-0 items-center text-[15.5px] text-weg">Einstellungen</Verweis>
            : <button type="button" onClick={starte} className="min-h-9 shrink-0 text-[15.5px] text-weg">Erneut<Tipphaptik /></button>}
        </>
      )}
    </div>
  )
}
