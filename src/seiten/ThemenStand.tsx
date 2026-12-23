import { ChevronRight } from 'lucide-react'
import { Liste, Randfeld } from '../bausteine/Liste'
import type { ThemaStand } from '../fortschritt/statistik'
import { gehe } from '../navigation'
import { THEMA_ICON } from '../taktik/symbole'
import { THEMEN, istThema } from '../taktik/themen'

/** Balken je Thema: Anteil gelöster Aufgaben. Antippen startet eine Übung dazu. */
export function ThemenBalken({ stand }: { stand: ThemaStand[] }) {
  return (
    <Liste>
      {stand.filter((s) => istThema(s.thema)).map((s) => {
        const t = s.thema as keyof typeof THEMEN
        const Icon = THEMA_ICON[t]
        return (
          <a
            key={t}
            href={`#/aufgaben/t/${t}`}
            onClick={(e) => { if (!e.metaKey && !e.ctrlKey) { e.preventDefault(); gehe(`/aufgaben/t/${t}`) } }}
            aria-label={`${THEMEN[t].name}: ${s.richtig} von ${s.gesamt} gelöst. Jetzt üben`}
            className="group flex min-h-[58px] items-stretch transition-colors hover:bg-karte/60 active:bg-karte"
          >
            <Randfeld><Icon strokeWidth={1.9} className="size-6" /></Randfeld>
            <span className="ml-4 flex flex-1 items-center gap-3 border-linie py-2.5 pr-4 group-not-first:border-t">
              <span className="flex-1">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="text-[17px] leading-[22px] font-medium">{THEMEN[t].name}</span>
                  <span className="text-[15px] text-leise tabular-nums">{s.richtig} von {s.gesamt}</span>
                </span>
                <span className="mt-1.5 block h-2 bg-karte-hoch">
                  <span className="block h-full rounded-r-[3px] bg-weg" style={{ width: `${s.quote * 100}%` }} />
                </span>
              </span>
              <ChevronRight aria-hidden="true" className="-mr-1.5 size-5 shrink-0 text-matt" strokeWidth={2} />
            </span>
          </a>
        )
      })}
    </Liste>
  )
}
