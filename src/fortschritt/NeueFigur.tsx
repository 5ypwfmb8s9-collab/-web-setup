import { useEffect, useState } from 'react'
import { figurBild } from '../brett/figuren'
import { useGeladen } from '../speicher/dauerhaft'
import type { ZielStand } from './aufstellung'
import { useAufstellung } from './leistung'

/** So lange steht die Meldung, passend zur Bewegung `meldung-oben`. */
const DAUER_MS = 4600

/** Kurze Meldung am oberen Rand, wenn ein Ziel erreicht ist und eine Figur aufs Brett kommt. Sie nimmt keine Berührung an. */
export function NeueFigur() {
  const alle = useAufstellung()
  // Kommt der gespeicherte Fortschritt verspätet, ist er keine Neuigkeit.
  const ziele = useGeladen() ? alle : null
  const [bekannt, setBekannt] = useState<ReadonlySet<string> | null>(null)
  /** Mehrere Ziele auf einmal kommen nacheinander dran. */
  const [offen, setOffen] = useState<ZielStand[]>([])
  const neu = offen.at(0)
  if (ziele) {
    const erreicht = ziele.filter((z) => z.erreicht)
    // Was schon beim Öffnen der App erreicht war, ist keine Neuigkeit.
    if (bekannt === null) setBekannt(new Set(erreicht.map((z) => z.feld)))
    else {
      const dazu = erreicht.filter((z) => !bekannt.has(z.feld))
      if (dazu.length > 0) {
        setBekannt(new Set(erreicht.map((z) => z.feld)))
        setOffen([...offen, ...dazu])
      }
    }
  }
  useEffect(() => {
    if (!neu) return
    const t = setTimeout(() => setOffen((o) => o.slice(1)), DAUER_MS)
    return () => clearTimeout(t)
  }, [neu])
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-center px-3 pt-[calc(var(--oben)+8px)]">
      {neu && (
        <div key={neu.feld} className="meldung-oben flex w-full max-w-[420px] items-stretch overflow-hidden rounded-[10px] bg-text text-tinte shadow-[0_8px_24px_rgb(10_14_32/0.55)]">
          <span className="flex w-[58px] shrink-0 items-center justify-center bg-dunkel"><img src={figurBild('w', neu.art)} alt="" className="size-12" /></span>
          <span className="py-2.5 pr-4 pl-3.5">
            <span className="block font-titel text-[18px] leading-[22px] font-semibold">Ziel erreicht: {neu.titel}</span>
            <span className="block text-[15px] leading-[19px]">Im Profil steht dafür eine neue Figur.</span>
          </span>
        </div>
      )}
    </div>
  )
}
