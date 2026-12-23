import { TriangleAlert } from 'lucide-react'
import { Denkpunkte } from './Denkpunkte'
import { useGeladen, useSpeicherVerloren } from '../speicher/dauerhaft'

/** Erscheint nur bei einer Störung: Der Fortschritt ist noch nicht gelesen, oder der Browser lässt nichts speichern. */
export function SpeicherWarnung() {
  const verloren = useSpeicherVerloren()
  const geladen = useGeladen()
  if (!verloren && geladen) return null
  if (!verloren) {
    return (
      <p role="status" className="mb-4 rounded-[10px] bg-karte p-3.5 text-[15px] leading-5">
        Dein gespeicherter Fortschritt wird noch geladen<Denkpunkte /><span className="mt-0.5 block text-leise">Bis dahin stehen hier zu kleine Zahlen. Du kannst schon üben, alles wird zusammengezählt.</span>
      </p>
    )
  }
  return (
    <p role="alert" className="mb-4 flex gap-2.5 rounded-[10px] bg-karte p-3.5 text-[15px] leading-5">
      <TriangleAlert aria-hidden="true" className="size-5 shrink-0 text-schlecht" />
      <span>Dein Fortschritt wird gerade nicht gespeichert. Öffne Zentrum nicht im privaten Fenster und prüf, ob auf dem Gerät noch Platz frei ist.</span>
    </p>
  )
}
