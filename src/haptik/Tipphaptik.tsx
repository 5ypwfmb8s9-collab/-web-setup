import { useHaptik } from './haptik'

/**
 * Lässt auf dem iPhone den Knopf klopfen, in dem es steht: Die unsichtbare Beschriftung gibt das
 * Antippen an einen Schalter weiter, und Safari klopft dabei. Anderswo zeichnet es nichts.
 */
export function Tipphaptik() {
  if (useHaptik() !== 'schalter') return null
  return (
    <label aria-hidden="true" className="tipphaptik">
      <input type="checkbox" switch="" tabIndex={-1} onClick={(e) => e.stopPropagation()} />
    </label>
  )
}
