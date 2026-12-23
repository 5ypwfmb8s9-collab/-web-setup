import type { LucideIcon } from 'lucide-react'
import { MiniBrett } from '../brett/MiniBrett'
import { gehe } from '../navigation'
import { aufgabenStellung, loeserFarbe, type Raetsel } from '../taktik/aufgaben'

/** Aufgabe, die man schon kennt: am Brett erkennt man sie schneller als am Namen. */
export function BrettKachel({ r, name, label, icon: Icon, farbe }: { r: Raetsel; name: string; label: string; icon: LucideIcon; farbe: string }) {
  const s = aufgabenStellung(r)
  return (
    <li>
      <a href={`#/aufgaben/id/${r.id}`} onClick={(e) => { if (!e.metaKey && !e.ctrlKey) { e.preventDefault(); gehe(`/aufgaben/id/${r.id}`) } }} aria-label={label} className="block">
        <MiniBrett fen={s.fen} unten={loeserFarbe(r)} letzter={s.letzter} className="w-full" />
        <span className="mt-1.5 flex items-center gap-1.5 text-[14px] leading-[18px]">
          <Icon aria-hidden="true" className={`size-[17px] shrink-0 ${farbe}`} strokeWidth={2.3} />
          <span className="truncate">{name}</span>
        </span>
      </a>
    </li>
  )
}

export const KACHELN = 'grid grid-cols-3 gap-x-2.5 gap-y-4 breit:grid-cols-4'
