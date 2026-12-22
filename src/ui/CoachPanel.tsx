import type { CoachUrteil, Bewertung } from '../coach/coach'

const FARBE: Record<Bewertung, string> = {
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
    </section>
  )
}
