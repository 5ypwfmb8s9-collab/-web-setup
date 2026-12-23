import type { ReactNode } from 'react'
import type { Color } from 'chess.js'
import type { LucideIcon } from 'lucide-react'
import { MiniBrett } from '../brett/MiniBrett'
import { gehe } from '../navigation'

/** Listeneintrag nach der Vorlage: links die Stellung, rechts Titel, Beschreibung und wer am Zug ist. */
export function BrettZeile({ zu, fen, unten, letzter, titel, text, icon: Icon, iconFarbe, fuss, grosserText }: {
  zu: string
  fen: string
  unten: Color
  letzter?: { from: string; to: string } | null
  titel: string
  text: ReactNode
  icon: LucideIcon
  iconFarbe?: string
  fuss: ReactNode
  grosserText?: boolean
}) {
  return (
    <a
      href={`#${zu}`}
      onClick={(e) => { if (!e.metaKey && !e.ctrlKey) { e.preventDefault(); gehe(zu) } }}
      className="-mx-2 flex gap-2.5 rounded-[12px] px-2 py-2 transition-colors hover:bg-karte/50 active:bg-karte"
    >
      <MiniBrett fen={fen} unten={unten} letzter={letzter} className="w-[36.8%] max-w-[190px] shrink-0 self-start" />
      <span className="flex min-w-0 flex-1 flex-col py-0.5">
        <span className="text-[15.5px] leading-[21px] font-semibold">{titel}</span>
        <span className={`mt-px block text-matt ${grosserText ? 'text-[13.5px] leading-[19px]' : 'text-[12px] leading-[14.5px]'}`}>{text}</span>
        <span className="mt-auto flex items-center gap-2.5 pt-2 text-[13.5px] text-[#b8b8b8]">
          <Icon aria-hidden="true" className="size-[30px] shrink-0" strokeWidth={1.6} style={{ color: iconFarbe ?? '#8a8a8a' }} />
          {fuss}
        </span>
      </span>
    </a>
  )
}
