import { Star } from 'lucide-react'
import { STERNE } from '../level/stand'

/** Drei Sterne nebeneinander, `n` davon gefüllt. Die Farbe kommt vom Text. */
export function Sterne({ n, className = 'size-5', stumm }: { n: number; className?: string; stumm?: boolean }) {
  return (
    <span role={stumm ? undefined : 'img'} aria-hidden={stumm} aria-label={stumm ? undefined : `${n} von ${STERNE} Sternen`} className="flex shrink-0 gap-[2px]">
      {Array.from({ length: STERNE }, (_, i) => (
        <Star key={i} aria-hidden="true" className={`${className} transition-[fill,opacity] duration-300 ${i < n ? '' : 'opacity-35'}`} fill={i < n ? 'currentColor' : 'none'} strokeWidth={2} />
      ))}
    </span>
  )
}
