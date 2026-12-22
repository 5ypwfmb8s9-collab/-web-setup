import type { CoachUrteil, Bewertung } from '../coach/coach'

const FARBE: Record<Bewertung, string> = {
  brillant: 'text-teal-300',
  stark: 'text-sky-300',
  bester: 'text-emerald-300',
  gut: 'text-lime-300',
  ungenau: 'text-amber-300',
  fehler: 'text-orange-400',
  patzer: 'text-red-400',
}

interface Props {
  urteil: CoachUrteil | null
  arbeitet: boolean
}

export function CoachPanel({ urteil, arbeitet }: Props) {
  if (!urteil) {
    return (
      <section className="rounded-xl bg-stone-800 p-4" aria-live="polite">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-stone-400">Coach</h2>
        <p className="mt-2 text-stone-300">
          {arbeitet
            ? 'Der Coach analysiert deinen Zug …'
            : 'Mache deinen ersten Zug. Danach siehst du hier, wie gut er war und warum.'}
        </p>
      </section>
    )
  }

  return (
    <section className="rounded-xl bg-stone-800 p-4" aria-live="polite">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-stone-400">Coach</h2>
      <p className={`mt-1 text-lg font-bold ${FARBE[urteil.bewertung]}`}>{urteil.titel}</p>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-stone-200">
        {urteil.begruendung.map((satz) => (
          <li key={satz}>{satz}</li>
        ))}
      </ul>
      {urteil.drohung && (
        <p className="mt-3 rounded-lg bg-red-950/60 p-2 text-red-200">
          <span className="font-semibold">Drohung: </span>
          {urteil.drohung}
        </p>
      )}
      {urteil.besserZug && (
        <p className="mt-3 text-sky-300">
          Der blaue Pfeil zeigt den besseren Zug: {urteil.besserZug.san}.
        </p>
      )}

      {urteil.warumBesser.length > 0 && (
        <div className="mt-4 rounded-lg bg-sky-950/50 p-3">
          <h3 className="font-semibold text-sky-200">Warum es besser ist</h3>
          <ul className="mt-2 space-y-1 text-stone-200">
            {urteil.warumBesser.map((satz) => (
              <li key={satz}>{satz}</li>
            ))}
          </ul>
        </div>
      )}

      {urteil.ideen.length > 0 && (
        <div className="mt-4">
          <h3 className="font-semibold text-stone-100">Die nächsten Züge (Stockfish)</h3>
          <ol className="mt-2 space-y-2 text-sm">
            {urteil.ideen.map((idee) => (
              <li key={`${idee.nummer}${idee.san}`} className="rounded-lg bg-stone-900 p-2">
                <p>
                  <span className="font-mono text-stone-400">{idee.nummer}</span>{' '}
                  <span className="font-semibold">{idee.san}</span>{' '}
                  <span className="text-stone-400">({idee.wer})</span>
                </p>
                <ul className="mt-1 list-disc pl-5 text-stone-300">
                  {idee.text.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        </div>
      )}

      {urteil.strategie.length > 0 && (
        <div className="mt-4 rounded-lg bg-emerald-950/50 p-3">
          <h3 className="font-semibold text-emerald-200">Dein Plan</h3>
          <ul className="mt-2 space-y-1 text-stone-200">
            {urteil.strategie.map((satz) => (
              <li key={satz}>{satz}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
