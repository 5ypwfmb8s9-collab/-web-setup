// Fängt Fehler beim Zeichnen ab. Ohne sie würde ein einziger Fehler die ganze App weiß werden lassen.
import { Component, type ReactNode } from 'react'
import { gehe } from '../navigation'
import { Knopf } from './Bedienung'

interface Eigenschaften {
  children: ReactNode
  /** Was stattdessen zu sehen ist. */
  ersatz: ReactNode
  /** Ändert sich der Wert, wird neu versucht, zum Beispiel beim nächsten Zug oder auf einer anderen Seite. */
  neuBei: string
}

export class Fehlergrenze extends Component<Eigenschaften, { kaputt: boolean }> {
  state = { kaputt: false }

  static getDerivedStateFromError() {
    return { kaputt: true }
  }

  componentDidUpdate(davor: Eigenschaften) {
    if (this.state.kaputt && davor.neuBei !== this.props.neuBei) this.setState({ kaputt: false })
  }

  render() {
    return this.state.kaputt ? this.props.ersatz : this.props.children
  }
}

/** Ersatz für eine ganze Seite. */
export function SeiteKaputt() {
  return (
    <div role="alert" className="mx-auto flex min-h-dvh max-w-[420px] flex-col justify-center gap-3 px-4">
      <h1 className="text-[26px] leading-8 font-semibold">Hier ist etwas schiefgegangen</h1>
      <p className="mb-2 text-leise">Die Seite lässt sich gerade nicht anzeigen. Deine Partien und dein Fortschritt sind gespeichert.</p>
      <Knopf art="haupt" onClick={() => location.reload()}>App neu laden</Knopf>
      <Knopf onClick={() => gehe('/')}>Zur Startseite</Knopf>
    </div>
  )
}
