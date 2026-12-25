import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Search, X } from 'lucide-react'
import { Tipphaptik } from '../haptik/Tipphaptik'

export interface Suchangaben {
  wert: string
  onChange: (wert: string) => void
  /** Was man sucht, z. B. „Eröffnung suchen“. */
  name: string
  platzhalter: string
}

/** Lupe im Kopf einer Seite. Beim Antippen klappt daraus das Suchfeld auf und bleibt offen, solange etwas darin steht. */
export function Suche({ wert, onChange, name, platzhalter }: Suchangaben) {
  const [offen, setOffen] = useState(wert !== '')
  const lupe = useRef<HTMLButtonElement>(null)
  const eingabe = useRef<HTMLInputElement>(null)

  function oeffne() {
    // Safari zeigt die Tastatur nur, wenn das Feld noch beim Antippen selbst den Fokus bekommt.
    flushSync(() => setOffen(true))
    eingabe.current?.focus()
  }
  function schliesse(mitTaste: boolean) {
    flushSync(() => setOffen(false))
    if (mitTaste) lupe.current?.focus()
  }
  function suche(neu: string) {
    onChange(neu)
    // Neue Treffer beginnen oben, auch wenn die Seite gerollt war.
    window.scrollTo(0, 0)
  }
  return (
    <div role="search">
      <button ref={lupe} type="button" aria-label={name} inert={offen} onClick={oeffne} className={`flex size-11 items-center justify-center rounded-full transition-colors hover:bg-karte active:bg-karte-hoch ${offen ? 'opacity-0' : ''}`}>
        <Search aria-hidden="true" className="size-[22px]" strokeWidth={2.1} />
        <Tipphaptik />
      </button>
      <div inert={!offen} data-offen={offen ? '' : undefined} className="suchfeld absolute inset-y-0.5 right-1.5 left-[50px] bg-karte">
        <Search aria-hidden="true" className="suchlupe pointer-events-none absolute top-[11px] left-[11px] size-[22px] text-leise" strokeWidth={2.1} />
        <input
          ref={eingabe}
          type="search"
          enterKeyHint="search"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          aria-label={name}
          placeholder={platzhalter}
          value={wert}
          onChange={(e) => suche(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
            if (e.key !== 'Escape') return
            e.preventDefault()
            if (wert) suche('')
            else schliesse(true)
          }}
          onBlur={(e) => { if (!wert && !e.currentTarget.parentElement?.contains(e.relatedTarget)) setOffen(false) }}
          className="size-full rounded-[10px] pr-11 pl-[42px] text-[17px] -outline-offset-3 placeholder:text-leise [&::-webkit-search-cancel-button]:hidden"
        />
        <button
          type="button"
          aria-label={wert ? 'Suche leeren' : 'Suche schließen'}
          onClick={(e) => {
            if (!wert) return schliesse(e.detail === 0)
            suche('')
            eingabe.current?.focus()
          }}
          className="absolute top-0 right-0 flex size-11 items-center justify-center rounded-[10px] text-leise -outline-offset-3 hover:text-text"
        >
          <X aria-hidden="true" className="size-5" />
          <Tipphaptik />
        </button>
      </div>
    </div>
  )
}
