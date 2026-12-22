export type FelderArt = 'schwachHell' | 'schwachDunkel' | 'aussenposten' | 'diagonalen' | 'laeufer' | 'zentrum'

export const FELDER_ARTEN: { art: FelderArt; text: string; erklaerung: string }[] = [
  { art: 'schwachHell', text: 'Schwache helle Felder', erklaerung: 'Felder, die keine eigenen Bauern mehr decken können.' },
  { art: 'schwachDunkel', text: 'Schwache dunkle Felder', erklaerung: 'Wie oben, auf dunklen Feldern.' },
  { art: 'aussenposten', text: 'Springer-Außenposten', erklaerung: 'Springer im Gegnerlager, gestützt von einem eigenen Bauern.' },
  { art: 'diagonalen', text: 'Offene Diagonalen', erklaerung: 'Freie Felder von Läufern (mindestens drei).' },
  { art: 'laeufer', text: 'Gute und schlechte Läufer', erklaerung: 'Läufer, die von eigenen Bauern eingeengt werden.' },
  { art: 'zentrum', text: 'Zentrumskontrolle', erklaerung: 'Wer die Zentrumsfelder d4, e4, d5, e5 stärker angreift.' },
]

