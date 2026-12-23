import { Sparkles, X } from 'lucide-react'
import { Denkpunkte } from '../bausteine/Denkpunkte'
import { aendere, useEinstellung } from '../speicher/einstellungen'
import { BRAUCHT_EINSTELLUNG, FEHLER_TEXT } from './claude'
import type { KiStand } from './useKiText'

/** Sagt unter dem Text, von wem er stammt, und was los ist, wenn keiner kommt. */
export function KiFuss({ stand, knopf = 'Von Claude erklären lassen' }: { stand: KiStand<unknown>; knopf?: string }) {
  const { phase, fehler, verworfen, starte } = stand
  if (phase === 'aus') return <Einladung />
  if (phase === 'wartet') return null
  return (
    <div className="mt-3 flex min-h-9 items-center gap-2 text-[13.5px] leading-[18px] text-leise" aria-live="polite" data-ki={phase}>
      {phase === 'bereit' ? (
        <button type="button" onClick={starte} className="flex min-h-9 items-center gap-2 text-[14.5px] text-orange"><Sparkles aria-hidden="true" className="size-[17px]" />{knopf}</button>
      ) : phase === 'schreibt' ? (
        <><Sparkles aria-hidden="true" className="size-4 shrink-0 text-orange" /><span>Claude schreibt</span><Denkpunkte /></>
      ) : phase === 'fertig' ? (
        <><Sparkles aria-hidden="true" className="size-4 shrink-0 text-orange" /><span>{verworfen === 0 ? 'Erklärt von Claude, berechnet von Stockfish' : 'Erklärt von Claude. Was nicht zur Stellung passte, wurde ersetzt.'}</span></>
      ) : fehler && (
        <>
          <span className="flex-1">{FEHLER_TEXT[fehler]}</span>
          {BRAUCHT_EINSTELLUNG.has(fehler)
            ? <a href="#/mehr/ki" className="flex min-h-9 shrink-0 items-center text-[14.5px] text-orange">Einstellungen</a>
            : <button type="button" onClick={starte} className="min-h-9 shrink-0 text-[14.5px] text-orange">Erneut</button>}
        </>
      )}
    </div>
  )
}

/** Einmaliger Hinweis, dass Claude die Erklärungen schreiben kann. */
function Einladung() {
  const { hinweisWeg } = useEinstellung('ki')
  if (hinweisWeg) return null
  return (
    <div className="mt-4 flex items-center gap-1 rounded-[11px] bg-karte pl-3 text-[14.5px] leading-[19px]">
      <Sparkles aria-hidden="true" className="size-5 shrink-0 text-orange" />
      <a href="#/mehr/ki" className="flex-1 py-2.5 pl-2">Claude kann dir die Züge ausführlicher erklären. <span className="text-orange">Einrichten</span></a>
      <button type="button" aria-label="Hinweis ausblenden" onClick={() => aendere('ki', { hinweisWeg: true })} className="flex size-11 shrink-0 items-center justify-center text-leise"><X aria-hidden="true" className="size-5" /></button>
    </div>
  )
}
