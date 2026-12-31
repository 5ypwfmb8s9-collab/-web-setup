import { Tipphaptik } from '../haptik/Tipphaptik'
import type { Blickpunkt } from '../taktik/angriff'

/** Was man vor einem Angriff auf den König prüft, als drei Zahlen. Antippen zeigt sie auf dem Brett. */
export function KoenigsBlick({ blick, gezeigt, onZeige }: { blick: Blickpunkt[]; gezeigt: string | null; onZeige: (b: Blickpunkt | null) => void }) {
  const offen = blick.find((b) => b.art === gezeigt)
  return (
    <div role="group" aria-label="Blick auf den König">
      <div className="grid grid-cols-3 gap-2">
        {blick.map((b) => (
          <button
            key={b.art}
            type="button"
            aria-pressed={b === offen}
            onClick={() => onZeige(b === offen ? null : b)}
            className={`flex min-h-[62px] flex-col items-center justify-center rounded-[10px] px-1 transition-colors ${b === offen ? 'bg-weg text-tinte' : 'bg-karte hover:bg-karte-hoch active:bg-karte-hoch'}`}
          >
            <span className="font-titel text-[25px] leading-[27px] font-semibold tabular-nums">{b.anzahl}</span>
            <span className={`text-[14.5px] leading-[18px] ${b === offen ? '' : 'text-leise'}`}>{b.name}</span>
            <Tipphaptik />
          </button>
        ))}
      </div>
      {offen && <p aria-live="polite" className="mt-2.5 text-[16px] leading-[22px]">{offen.text}</p>}
    </div>
  )
}
