import type { LucideIcon } from 'lucide-react'
import { Verweis } from '../bausteine/Verweis'
import { MiniBrett } from '../brett/MiniBrett'
import { aufgabenStellung, loeserFarbe, type Raetsel } from '../taktik/aufgaben'

/** Aufgabe, die man schon kennt: am Brett erkennt man sie schneller als am Namen. */
export function BrettKachel({ r, name, label, icon: Icon, farbe }: { r: Raetsel; name: string; label: string; icon: LucideIcon; farbe: string }) {
  const s = aufgabenStellung(r)
  return (
    <li>
      <Verweis zu={`/aufgaben/id/${r.id}`} aria-label={label} className="block transition-[filter] active:brightness-85">
        <MiniBrett fen={s.fen} unten={loeserFarbe(r)} letzter={s.letzter} className="w-full" />
        <span className="mt-1.5 flex items-center gap-1.5 text-[14px] leading-[18px]">
          <Icon aria-hidden="true" className={`size-[17px] shrink-0 ${farbe}`} strokeWidth={2.3} />
          <span className="truncate">{name}</span>
        </span>
      </Verweis>
    </li>
  )
}

export const KACHELN = 'grid grid-cols-3 gap-x-2.5 gap-y-4 breit:grid-cols-4'
