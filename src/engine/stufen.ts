// Acht Spielstärken. Jede Stufe setzt den "Skill Level" der Engine und die Bedenkzeit pro Zug.
export interface Spielstaerke {
  nummer: number
  name: string
  skill: number
  bedenkzeitMs: number
}

export const STUFEN: Spielstaerke[] = [
  { nummer: 1, name: 'Sehr leicht', skill: 0, bedenkzeitMs: 150 },
  { nummer: 2, name: 'Leicht', skill: 2, bedenkzeitMs: 250 },
  { nummer: 3, name: 'Mittel leicht', skill: 5, bedenkzeitMs: 400 },
  { nummer: 4, name: 'Mittel', skill: 8, bedenkzeitMs: 600 },
  { nummer: 5, name: 'Mittel schwer', skill: 11, bedenkzeitMs: 800 },
  { nummer: 6, name: 'Schwer', skill: 14, bedenkzeitMs: 1000 },
  { nummer: 7, name: 'Sehr schwer', skill: 17, bedenkzeitMs: 1200 },
  { nummer: 8, name: 'Stark', skill: 20, bedenkzeitMs: 1500 },
]

export const STANDARD_STUFE = 3

export function stufeZu(nummer: number): Spielstaerke {
  return STUFEN.find((s) => s.nummer === nummer) ?? STUFEN[STANDARD_STUFE - 1]
}

/** Wie lange der Coach an einer Stellung rechnet, siehe Einstellungen. */
export const GRUENDLICH_TEXT = { schnell: 'Schnell', normal: 'Normal', gruendlich: 'Gründlich' }
