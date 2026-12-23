import { useEffect, useState } from 'react'
import { tagVon } from './statistik'

/** Der heutige Tag. Bleibt die App über Nacht offen, rückt er beim Wiederkommen und spätestens nach einer Minute weiter. */
export function useHeute(): Date {
  const [heute, setHeute] = useState(() => new Date())
  useEffect(() => {
    const pruefe = () => setHeute((alt) => {
      const jetzt = new Date()
      return tagVon(alt) === tagVon(jetzt) ? alt : jetzt
    })
    document.addEventListener('visibilitychange', pruefe)
    const uhr = setInterval(pruefe, 60_000)
    return () => {
      document.removeEventListener('visibilitychange', pruefe)
      clearInterval(uhr)
    }
  }, [])
  return heute
}
