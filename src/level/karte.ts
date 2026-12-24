// Was die Karte weiß, während sie nicht zu sehen ist.

export const gemerkt: {
  /** Hier stand die Figur zuletzt. Von dort zieht sie weiter. */
  figur: number | null
  /** Nach einem geschafften Level soll sich gleich das nächste zeigen. */
  naechstes: boolean
} = { figur: null, naechstes: false }
