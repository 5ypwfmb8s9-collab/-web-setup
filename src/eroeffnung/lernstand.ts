// Welche Eröffnungen sind gelernt? Die Liste ist nach dem letzten fehlerfreien Durchgang geordnet, die
// älteste steht vorn. Kursvarianten heißen „kurs:nummer“, Einträge des Verzeichnisses „v:züge“ und,
// wenn man die andere Seite übt, „v:züge/w“ oder „v:züge/b“.
import { einstellung, setzeEinstellung } from '../speicher/einstellungen'
import { KURSE } from './kurse'
import { lernSeite, seiteVon, type Eintrag, type Verzeichnis } from './verzeichnis'

export const kennungZu = (e: Eintrag, farbe: 'w' | 'b') => `v:${e.id}${farbe === seiteVon(e) ? '' : `/${farbe}`}`
export const adresseZu = (e: Eintrag, farbe: 'w' | 'b' = lernSeite(e)) => `/lernen/linie/${e.id}${farbe === seiteVon(e) ? '' : `/${farbe}`}`

/** Merkt sich einen fehlerfreien Durchgang. Schon gelernte Varianten rücken ans Ende und kommen damit später wieder dran. */
export function merkeGelernt(kennung: string): void {
  setzeEinstellung('eroeffnungen', [...einstellung('eroeffnungen').filter((k) => k !== kennung), kennung])
}

/** Gelernte Varianten aus den Kursen, ohne die Einträge des Verzeichnisses. */
export const ausKursen = (gelernt: string[]) => gelernt.filter((k) => !k.startsWith('v:'))

/** Die Züge der Verzeichniseinträge, die gelernt sind, egal mit welcher Seite. */
export const ausVerzeichnis = (gelernt: string[]) => new Set(gelernt.filter((k) => k.startsWith('v:')).map((k) => k.slice(2).split('/')[0]))

export interface Wiederholung {
  name: string
  zu: string
}

/** Was am längsten nicht mehr geübt wurde. Einträge des Verzeichnisses zählen erst, wenn es geladen ist. */
export function naechsteWiederholung(gelernt: string[], v: Verzeichnis | null): Wiederholung | null {
  for (const k of gelernt) {
    if (k.startsWith('v:')) {
      const [id, farbe] = k.slice(2).split('/')
      const e = v?.nachId.get(id)
      if (e) return { name: e.name, zu: adresseZu(e, farbe === 'w' || farbe === 'b' ? farbe : seiteVon(e)) }
    } else {
      const [id, nr] = k.split(':')
      const kurs = KURSE.find((x) => x.id === id)
      const l = kurs?.linien[Number(nr)]
      if (kurs && l) return { name: `${kurs.name}: ${l.titel}`, zu: `/lernen/eroeffnung/${id}/${nr}` }
    }
  }
  return null
}
