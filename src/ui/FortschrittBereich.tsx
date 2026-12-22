import { useEffect, useState } from 'react'
import { alle } from '../speicher/db'
import {
  naechsteUebung,
  staerkenUndSchwaechen,
  tagesSerie,
  themenStand,
  type Aktivitaet,
} from '../fortschritt/statistik'
import { THEMA_TEXT } from '../taktik/puzzles'

export function FortschrittBereich() {
  const [aktivitaeten, setAktivitaeten] = useState<Aktivitaet[] | null>(null)
  const [fehler, setFehler] = useState(false)
  // Das Datum wird einmal beim Öffnen festgehalten, damit die Anzeige stabil bleibt.
  const [heute] = useState(() => new Date())

  useEffect(() => {
    alle<Aktivitaet>('aktivitaeten')
      .then(setAktivitaeten)
      .catch(() => setFehler(true))
  }, [])

  if (fehler) return <p className="text-red-300">Der Fortschritt konnte nicht geladen werden.</p>
  if (!aktivitaeten) return <p className="text-stone-300">Lade Fortschritt…</p>

  const serie = tagesSerie(aktivitaeten, heute)
  const stand = themenStand(aktivitaeten)
  const { staerken, schwaechen } = staerkenUndSchwaechen(stand)
  const themenNamen = Object.keys(THEMA_TEXT).map((k) => THEMA_TEXT[k as keyof typeof THEMA_TEXT].name)
  const vorschlag = naechsteUebung(stand, themenNamen)
  const richtigGesamt = aktivitaeten.filter((a) => a.richtig).length

  return (
    <section className="flex flex-col gap-4" aria-label="Fortschritt">
      <h2 className="text-xl font-bold">Fortschritt</h2>

      <div className="grid grid-cols-3 gap-2 text-center">
        <Kachel titel="Tage in Folge" wert={serie} />
        <Kachel titel="Aufgaben gesamt" wert={aktivitaeten.length} />
        <Kachel
          titel="Quote"
          wert={aktivitaeten.length ? `${Math.round((richtigGesamt / aktivitaeten.length) * 100)} %` : '–'}
        />
      </div>

      <div className="rounded-lg bg-sky-950/60 p-3 text-sky-100">
        <p className="font-semibold">Nächste Übung</p>
        <p className="text-sm">{vorschlag}</p>
      </div>

      <div>
        <h3 className="font-semibold">Ergebnis nach Thema</h3>
        {stand.length === 0 && <p className="text-sm text-stone-400">Noch keine Aufgaben gelöst.</p>}
        <ul className="mt-2 flex flex-col gap-1 text-sm">
          {stand.map((s) => (
            <li key={s.thema} className="flex justify-between rounded bg-stone-900 px-3 py-2">
              <span>{THEMA_TEXT[s.thema as keyof typeof THEMA_TEXT]?.name ?? s.thema}</span>
              <span>
                {s.richtig} von {s.gesamt} richtig
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <div>
          <h3 className="font-semibold text-emerald-200">Stärken</h3>
          <p className="text-sm text-stone-300">
            {staerken.length ? staerken.map((s) => THEMA_TEXT[s.thema as keyof typeof THEMA_TEXT]?.name ?? s.thema).join(', ') : 'Noch zu wenig Daten.'}
          </p>
        </div>
        <div>
          <h3 className="font-semibold text-amber-200">Schwächen</h3>
          <p className="text-sm text-stone-300">
            {schwaechen.length ? schwaechen.map((s) => THEMA_TEXT[s.thema as keyof typeof THEMA_TEXT]?.name ?? s.thema).join(', ') : 'Keine klaren Schwächen.'}
          </p>
        </div>
      </div>
    </section>
  )
}

function Kachel({ titel, wert }: { titel: string; wert: number | string }) {
  return (
    <div className="rounded-lg bg-stone-900 p-3">
      <p className="text-xs text-stone-400">{titel}</p>
      <p className="text-2xl font-bold">{wert}</p>
    </div>
  )
}
