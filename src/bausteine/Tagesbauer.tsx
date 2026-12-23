import { useEffect, useState } from 'react'
import { figurBild } from '../brett/figuren'
import { bauernReihe, TAGESZIEL } from '../fortschritt/statistik'
import { gehe } from '../navigation'

/** Hier stand der Bauer, als die Startseite zuletzt zu sehen war. Von dort geht er weiter. */
let zuletzt: number | null = null

/** Das Tagesziel als Linie vom Brett: Mit jeder Übung geht der Bauer ein Feld weiter, auf dem achten wird er zur Dame. */
export function Tagesbauer({ uebungen }: { uebungen: number }) {
  const reihe = bauernReihe(uebungen)
  const [steht, setSteht] = useState(zuletzt ?? reihe)
  useEffect(() => {
    zuletzt = reihe
    // Erst das alte Feld zeichnen lassen, dann ziehen.
    const t = setTimeout(() => setSteht(reihe), 320)
    return () => clearTimeout(t)
  }, [reihe])
  const rest = Math.max(0, TAGESZIEL - uebungen)
  const dame = steht === 8
  const text = rest === 0 ? 'Dein Bauer ist heute zur Dame geworden' : uebungen === 0 ? `Mit ${TAGESZIEL} Übungen wird dein Bauer zur Dame` : `Noch ${rest === 1 ? 'eine Übung' : `${rest} Übungen`} bis zur Dame`
  return (
    <a
      href="#/fortschritt"
      onClick={(e) => { if (!e.metaKey && !e.ctrlKey) { e.preventDefault(); gehe('/fortschritt') } }}
      aria-label={`Tagesziel: ${text}`}
      className="-mx-4 mb-4 block active:brightness-95 breit:mx-0"
    >
      <span aria-hidden="true" className="flex items-baseline justify-between gap-3 px-4 pb-2.5 text-[15.5px] leading-5 breit:px-0">
        <span>{text}</span>
        <span className="shrink-0 text-leise tabular-nums">{uebungen > TAGESZIEL ? uebungen : `${uebungen}/${TAGESZIEL}`}</span>
      </span>
      <span aria-hidden="true" className="relative grid grid-cols-8">
        {Array.from({ length: 8 }, (_, i) => (
          <span key={i} className={`relative aspect-square ${i % 2 === 0 ? 'bg-dunkel' : 'bg-hell'}`}>
            <span className={`absolute inset-0 bg-[rgb(158_128_255/0.55)] transition-opacity duration-500 ${i >= 1 && i < steht - 1 ? '' : 'opacity-0'}`} />
            <span className={`absolute top-0.5 left-1 text-[11px] leading-[14px] font-bold ${i % 2 === 0 ? 'text-tinte' : 'text-[#4f5f92]'}`}>{i + 1}</span>
            {i === 7 && !dame && <img src={figurBild('w', 'q')} alt="" className="relative size-full opacity-30" />}
          </span>
        ))}
        <span className="absolute inset-y-0 left-0 w-1/8 transition-transform duration-600 ease-[cubic-bezier(0.3,0.1,0.25,1)] motion-reduce:transition-none" style={{ transform: `translateX(${(steht - 1) * 100}%)` }}>
          <img key={dame ? 'q' : 'p'} src={figurBild('w', dame ? 'q' : 'p')} alt="" className="size-full" />
        </span>
      </span>
    </a>
  )
}
