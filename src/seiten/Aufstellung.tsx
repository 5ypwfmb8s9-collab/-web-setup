import { useState } from 'react'
import { Check, ChevronRight } from 'lucide-react'
import { Ueberschrift } from '../bausteine/Liste'
import { figurBild } from '../brett/figuren'
import { naechstesZiel, type ZielStand } from '../fortschritt/aufstellung'
import { useAufstellung } from '../fortschritt/leistung'
import { gehe } from '../navigation'
import { vibriere } from '../haptik/haptik'

const NAME = { p: 'Bauer', n: 'Springer', b: 'Läufer', r: 'Turm', q: 'Dame', k: 'König' }
const hell = (feld: string) => (feld.charCodeAt(0) - 97 + Number(feld[1])) % 2 === 0

/** Die Ziele als die beiden Grundreihen von Weiß. Was erreicht ist, steht auf dem Brett. */
export function Aufstellung() {
  const ziele = useAufstellung()
  const [gewaehlt, setGewaehlt] = useState<string | null>(null)
  const da = ziele?.filter((z) => z.erreicht).length ?? 0
  const z = ziele && (ziele.find((x) => x.feld === gewaehlt) ?? naechstesZiel(ziele) ?? ziele[12])
  return (
    <section aria-label="Deine Aufstellung">
      <Ueberschrift neben={ziele && <span className="text-[15.5px] text-leise tabular-nums">{da} von {ziele.length}</span>}>Deine Aufstellung</Ueberschrift>
      <p className="-mt-1.5 mb-3 text-[16px] leading-[22px] text-leise">Jedes Ziel bringt eine Figur aufs Brett. Tipp auf ein Feld, dann siehst du, was dafür fehlt.</p>
      <div className="-mx-4 grid min-h-[calc(100vw/4)] grid-cols-8 breit:mx-0 breit:min-h-0">
        {ziele?.map((x) => (
          <button
            key={x.feld}
            type="button"
            aria-pressed={z?.feld === x.feld}
            aria-label={`${NAME[x.art]} ${x.feld}: ${x.titel}, ${x.erreicht ? 'erreicht' : `${x.stand} von ${x.zahl}`}`}
            onClick={() => { vibriere('tick'); setGewaehlt(x.feld) }}
            className={`relative aspect-square focus-visible:z-1 ${hell(x.feld) ? 'bg-hell' : 'bg-dunkel'} ${z?.feld === x.feld ? 'shadow-[inset_0_0_0_3px_#7a52e8]' : ''}`}
          >
            <img src={figurBild('w', x.art)} alt="" className={`size-full ${x.erreicht ? '' : 'opacity-25 grayscale'}`} />
          </button>
        ))}
      </div>
      {z && <ZielText z={z} />}
    </section>
  )
}

function ZielText({ z }: { z: ZielStand }) {
  return (
    <a
      href={`#${z.zu}`}
      onClick={(e) => { if (!e.metaKey && !e.ctrlKey) { e.preventDefault(); gehe(z.zu) } }}
      className="-mx-4 flex min-h-[84px] items-center gap-3 bg-karte px-4 py-3 transition-colors hover:bg-karte-hoch/70 active:bg-karte-hoch breit:mx-0"
    >
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-3">
          <span className="text-[17px] leading-[22px] font-medium">{z.titel}</span>
          <span className="shrink-0 text-[15.5px] text-leise tabular-nums">{z.erreicht ? <span className="flex items-center gap-1 text-gut"><Check aria-hidden="true" className="size-[18px]" strokeWidth={2.6} />Erreicht</span> : `${z.stand} von ${z.zahl}`}</span>
        </span>
        <span className="block text-[14.5px] leading-[19px] text-leise">{z.text}</span>
        {!z.erreicht && z.zahl > 1 && <span className="mt-2 block h-2 bg-karte-hoch"><span className="block h-full rounded-r-[3px] bg-weg" style={{ width: `${(z.stand / z.zahl) * 100}%` }} /></span>}
      </span>
      <ChevronRight aria-hidden="true" className="-mr-1.5 size-5 shrink-0 text-matt" strokeWidth={2} />
    </a>
  )
}
