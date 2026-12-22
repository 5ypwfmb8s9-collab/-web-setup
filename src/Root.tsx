import { useState } from 'react'
import App from './App'
import { LektionenBereich } from './ui/LektionenBereich'
import { TaktikBereich } from './ui/TaktikBereich'
import { FortschrittBereich } from './ui/FortschrittBereich'

type Reiter = 'partie' | 'lektionen' | 'taktik' | 'fortschritt'

/** Oberste Ebene: Umschalten zwischen Partie und Lektionen. */
export default function Root() {
  const [reiter, setReiter] = useState<Reiter>('partie')
  return (
    <div className="mx-auto max-w-md bg-stone-900 text-stone-100">
      <nav className="sticky top-0 z-40 flex gap-2 bg-stone-900 px-4 pt-4" aria-label="Bereiche">
        {(['partie', 'lektionen', 'taktik', 'fortschritt'] as const).map((r) => (
          <button
            key={r}
            type="button"
            aria-pressed={reiter === r}
            onClick={() => setReiter(r)}
            className={`flex-1 rounded-lg py-2 text-sm font-medium ${reiter === r ? 'bg-emerald-700' : 'bg-stone-800'}`}
          >
            {({ partie: 'Partie', lektionen: 'Lektionen', taktik: 'Taktik', fortschritt: 'Fortschritt' } as const)[r]}
          </button>
        ))}
      </nav>
      {reiter === 'partie' ? (
        <App />
      ) : (
        <main className="flex min-h-dvh flex-col gap-4 p-4">
          {reiter === 'lektionen' ? <LektionenBereich /> : reiter === 'taktik' ? <TaktikBereich /> : <FortschrittBereich />}
        </main>
      )}
    </div>
  )
}
