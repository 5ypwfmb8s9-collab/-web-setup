import { ChevronRight } from 'lucide-react'
import { Karte } from '../bausteine/Liste'
import type { ThemaStand } from '../fortschritt/statistik'
import { gehe } from '../navigation'
import { THEMA_ICON } from '../taktik/symbole'
import { THEMEN, istThema } from '../taktik/themen'

/** Balken je Thema: Anteil gelöster Aufgaben. Antippen startet eine Übung dazu. */
export function ThemenBalken({ stand }: { stand: ThemaStand[] }) {
  return (
    <Karte>
      {stand.filter((s) => istThema(s.thema)).map((s) => {
        const t = s.thema as keyof typeof THEMEN
        const Icon = THEMA_ICON[t]
        return (
          <a
            key={t}
            href={`#/aufgaben/t/${t}`}
            onClick={(e) => { if (!e.metaKey && !e.ctrlKey) { e.preventDefault(); gehe(`/aufgaben/t/${t}`) } }}
            aria-label={`${THEMEN[t].name}: ${s.richtig} von ${s.gesamt} gelöst. Jetzt üben`}
            className="group flex items-stretch transition-colors hover:bg-karte-hoch/60 active:bg-karte-hoch"
          >
            <Icon aria-hidden="true" strokeWidth={1.9} className="ml-[18px] size-[22px] shrink-0 self-center text-orange" />
            <span className="ml-[17px] flex flex-1 items-center gap-3 border-linie py-2.5 pr-[15px] group-not-first:border-t-[0.5px]">
              <span className="flex-1">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="text-[16px] leading-5">{THEMEN[t].name}</span>
                  <span className="text-[13.5px] text-leise tabular-nums">{s.richtig} von {s.gesamt}</span>
                </span>
                <span className="mt-1.5 block h-[7px] overflow-hidden rounded-full bg-[#4a3520]">
                  <span className="block h-full rounded-r-[4px] bg-orange" style={{ width: `${s.quote * 100}%` }} />
                </span>
              </span>
              <ChevronRight aria-hidden="true" className="size-[19px] shrink-0 text-[#636366]" strokeWidth={2} />
            </span>
          </a>
        )
      })}
    </Karte>
  )
}
