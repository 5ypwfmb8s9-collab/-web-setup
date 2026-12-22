import { STUFEN } from '../engine/stufen'

interface Props {
  aktuell: number
  onWaehlen: (nummer: number) => void
  onAbbrechen: () => void
}

export function StaerkeWahl({ aktuell, onWaehlen, onAbbrechen }: Props) {
  return (
    <section className="rounded-xl bg-stone-800 p-3" role="dialog" aria-label="Spielstärke wählen">
      <p className="mb-2 font-semibold">Spielstärke für die neue Partie</p>
      <div className="grid grid-cols-2 gap-2">
        {STUFEN.map((s) => (
          <button
            key={s.nummer}
            type="button"
            onClick={() => onWaehlen(s.nummer)}
            aria-pressed={s.nummer === aktuell}
            className={`rounded-lg px-2 py-2 text-left text-sm ${
              s.nummer === aktuell ? 'bg-emerald-700' : 'bg-stone-700 hover:bg-stone-600'
            }`}
          >
            <span className="font-bold">Stufe {s.nummer}</span> · {s.name}
          </button>
        ))}
      </div>
      <button type="button" onClick={onAbbrechen} className="mt-2 w-full rounded-lg bg-stone-900 py-2 text-sm">
        Abbrechen
      </button>
    </section>
  )
}
