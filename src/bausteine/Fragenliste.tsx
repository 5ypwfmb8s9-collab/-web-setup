import { Tipphaptik } from '../haptik/Tipphaptik'

/** Die Fragen der Denkfolge mit ihren Antworten. Antippen zeigt die Antwort auf dem Brett. */
export function Fragenliste({ fragen, gezeigt, onWahl }: { fragen: { titel: string; text: string }[]; gezeigt: number | null; onWahl: (i: number) => void }) {
  return (
    <ol>
      {fragen.map((f, i) => (
        <li key={f.titel}>
          <button type="button" aria-pressed={gezeigt === i} onClick={() => onWahl(i)} className={`relative w-full rounded-lg px-2.5 py-2 text-left transition-colors ${gezeigt === i ? 'bg-karte-hoch' : ''}`}>
            <span className="block text-[14.5px] leading-[18px] text-leise">{f.titel}</span>
            <span className="block text-[16px] leading-[22px]">{f.text}</span>
            <Tipphaptik />
          </button>
        </li>
      ))}
    </ol>
  )
}
