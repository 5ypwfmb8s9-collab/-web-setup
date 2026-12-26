import { figurBild } from '../brett/figuren'
import type { Matt } from '../taktik/matt'
import { mattRollen, mattTitel } from '../taktik/mattText'

/** Nach dem Matt: Welche Figuren haben es zusammen geschafft, und was tut jede davon? */
export function MattFiguren({ matt, bild }: { matt: Matt; bild?: string }) {
  const titel = mattTitel(matt, bild)
  return (
    <section aria-label={titel}>
      <h3 className="mb-1.5 text-[16px] leading-[22px] font-semibold">{titel}</h3>
      <ul className="flex flex-col gap-1.5">
        {mattRollen(matt).map((r) => (
          <li key={r.feld} className="flex items-center gap-2.5 text-[16px] leading-[22px]">
            <img src={figurBild(matt.farbe, r.art)} alt="" className="size-9 shrink-0 self-start bg-dunkel p-px" />
            <span className="py-[7px]">{r.text}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
