// Eröffnungen, die ein Herz haben. Ein Kurs heißt „k:kurs“, ein Eintrag des Verzeichnisses „v:züge“. Die zuletzt
// gemerkte steht vorn.
import { einstellung, setzeEinstellung } from '../speicher/einstellungen'
import { KURSE, type Kurs } from './kurse'
import type { Eintrag, Verzeichnis } from './verzeichnis'

export const lieblingKurs = (k: Kurs) => `k:${k.id}`
export const lieblingEintrag = (e: Eintrag) => `v:${e.id}`

export function setzeLiebling(kennung: string, an: boolean): void {
  const andere = einstellung('lieblinge').filter((k) => k !== kennung)
  setzeEinstellung('lieblinge', an ? [kennung, ...andere] : andere)
}

export type Liebling = { kurs: Kurs } | { eintrag: Eintrag }

/** Was hinter den Kennungen steckt. Einträge des Verzeichnisses kommen dazu, sobald es geladen ist. */
export function lieblingeAus(kennungen: string[], v: Verzeichnis | null): Liebling[] {
  return kennungen.flatMap((k): Liebling[] => {
    const id = k.slice(2)
    if (k.startsWith('k:')) return KURSE.filter((x) => x.id === id).map((kurs) => ({ kurs }))
    const eintrag = k.startsWith('v:') ? v?.nachId.get(id) : undefined
    return eintrag ? [{ eintrag }] : []
  })
}
