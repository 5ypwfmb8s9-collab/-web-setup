export type FelderArt = 'schwachHell' | 'schwachDunkel' | 'aussenposten' | 'diagonalen' | 'laeufer' | 'zentrum'

export const FELDER_ARTEN: { art: FelderArt; text: string; erklaerung: string }[] = [
  { art: 'schwachHell', text: 'Schwache helle Felder', erklaerung: 'Kein Bauer kann sie mehr decken. Rot sind deine, grün die des Gegners.' },
  { art: 'schwachDunkel', text: 'Schwache dunkle Felder', erklaerung: 'Dasselbe auf den dunklen Feldern.' },
  { art: 'aussenposten', text: 'Springer-Außenposten', erklaerung: 'Springer, die ein Bauer stützt und kein Bauer vertreiben kann' },
  { art: 'diagonalen', text: 'Offene Diagonalen', erklaerung: 'Freie Wege der Läufer ab drei Feldern' },
  { art: 'laeufer', text: 'Gute und schlechte Läufer', erklaerung: 'Grün sind aktive Läufer, rot die von eigenen Bauern eingesperrten.' },
  { art: 'zentrum', text: 'Zentrumskontrolle', erklaerung: 'Grün: Du bist dort stärker. Rot: Der Gegner ist es.' },
]
