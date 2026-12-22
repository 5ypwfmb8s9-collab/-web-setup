export type FelderArt = 'schwachHell' | 'schwachDunkel' | 'aussenposten' | 'diagonalen' | 'laeufer' | 'zentrum'

export const FELDER_ARTEN: { art: FelderArt; text: string; erklaerung: string }[] = [
  { art: 'schwachHell', text: 'Schwache helle Felder', erklaerung: 'Felder, die keine eigenen Bauern mehr decken können.' },
  { art: 'schwachDunkel', text: 'Schwache dunkle Felder', erklaerung: 'Wie oben, auf dunklen Feldern.' },
  { art: 'aussenposten', text: 'Springer-Außenposten', erklaerung: 'Springer im Gegnerlager, gestützt von einem eigenen Bauern.' },
  { art: 'diagonalen', text: 'Offene Diagonalen', erklaerung: 'Freie Felder von Läufern (mindestens drei).' },
  { art: 'laeufer', text: 'Gute und schlechte Läufer', erklaerung: 'Läufer, die von eigenen Bauern eingeengt werden.' },
  { art: 'zentrum', text: 'Zentrumskontrolle', erklaerung: 'Wer die Zentrumsfelder d4, e4, d5, e5 stärker angreift.' },
]

interface Props {
  an: Record<FelderArt, boolean>
  onUmschalten: (art: FelderArt) => void
  laeuferTexte: string[]
  zentrumText: string
}

export function FelderPanel({ an, onUmschalten, laeuferTexte, zentrumText }: Props) {
  return (
    <section className="rounded-xl bg-stone-800 p-4">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-stone-400">Felder-Ansicht</h2>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {FELDER_ARTEN.map((f) => (
          <button
            key={f.art}
            type="button"
            aria-pressed={an[f.art]}
            onClick={() => onUmschalten(f.art)}
            title={f.erklaerung}
            className={`rounded-lg px-2 py-2 text-left text-sm ${an[f.art] ? 'bg-sky-700' : 'bg-stone-700'}`}
          >
            {f.text}
          </button>
        ))}
      </div>
      {an.laeufer && laeuferTexte.length > 0 && (
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-stone-200">
          {laeuferTexte.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      )}
      {an.zentrum && <p className="mt-3 text-sm text-stone-200">{zentrumText}</p>}
    </section>
  )
}
