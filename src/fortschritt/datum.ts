import { tagVon } from './statistik'

/** „Heute“, „Gestern“, sonst „3. Dezember“ (mit Jahr, wenn es ein anderes ist). */
export function tagName(zeit: string | Date, heute: Date): string {
  const d = new Date(zeit)
  if (tagVon(d) === tagVon(heute)) return 'Heute'
  const gestern = new Date(heute.getFullYear(), heute.getMonth(), heute.getDate() - 1, 12)
  if (tagVon(d) === tagVon(gestern)) return 'Gestern'
  return d.toLocaleDateString('de-DE', { day: 'numeric', month: 'long', ...(d.getFullYear() === heute.getFullYear() ? {} : { year: 'numeric' }) })
}
