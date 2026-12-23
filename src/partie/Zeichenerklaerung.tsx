import { Blatt } from '../bausteine/Bedienung'
import { Zugsymbol } from '../brett/Zugsymbol'
import { BEWERTUNGEN } from '../coach/einstufung'
import { KATEGORIEN } from '../coach/kategorien'

/** Was die elf Zeichen an den Figuren bedeuten und wann die App sie vergibt. */
export function Zeichenerklaerung({ offen, onZu }: { offen: boolean; onZu: () => void }) {
  return (
    <Blatt titel="Was bedeuten die Zeichen?" offen={offen} onZu={onZu}>
      <p className="text-[15px] leading-[21px] text-leise">Stockfish rechnet aus, wie sehr ein Zug deine Gewinnchance verändert. Daraus ergibt sich das Zeichen an der Figur.</p>
      <dl className="mt-3">
        {BEWERTUNGEN.map((art) => {
          const k = KATEGORIEN[art]
          return (
            <div key={art} className="flex gap-3 border-t-[0.5px] border-linie py-2.5">
              <Zugsymbol art={art} stumm className="mt-0.5 size-[26px] shrink-0" />
              <div className="min-w-0">
                <dt className="text-[16px] leading-[21px] font-semibold">{k.name}{k.zeichen && <span className="ml-1.5 text-leise">{k.zeichen}</span>}</dt>
                <dd className="text-[14.5px] leading-[20px]">{k.bedeutung} <span className="text-leise">{k.wann}</span></dd>
              </div>
            </div>
          )
        })}
      </dl>
    </Blatt>
  )
}
