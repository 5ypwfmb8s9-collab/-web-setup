// Farbflächen der Felder-Ansicht, immer aus Sicht des Spielers: grün ist gut für dich, rot schlecht.
import type { Chess, Color } from 'chess.js'
import { aussenposten, laeuferUrteile, offeneDiagonalen, schwacheFelder, zentrumsKontrolle } from './felder'
import type { FelderArt } from './felderArten'

export const FARBEN = {
  gut: 'rgb(52 168 83 / 0.62)',
  schlecht: 'rgb(222 60 50 / 0.6)',
  beide: 'rgb(238 196 40 / 0.62)',
  neutral: 'rgb(120 120 120 / 0.5)',
  weg: 'rgb(70 140 230 / 0.5)',
}

export function markierungen(spiel: Chess, an: ReadonlySet<FelderArt>, ich: Color): Map<string, { farbe: string; art: FelderArt }> {
  const karte = new Map<string, { farbe: string; art: FelderArt }>()
  const setze = (feld: string, farbe: string, art: FelderArt) => {
    const alt = karte.get(feld)
    if (!alt) karte.set(feld, { farbe, art })
    // Schwach für beide Seiten: weder nur gut noch nur schlecht.
    else if (alt.art === art && alt.farbe !== farbe) karte.set(feld, { farbe: FARBEN.beide, art })
  }
  const gegner: Color = ich === 'w' ? 'b' : 'w'
  if (an.has('aussenposten')) for (const a of aussenposten(spiel)) setze(a.feld, a.farbe === ich ? FARBEN.gut : FARBEN.schlecht, 'aussenposten')
  if (an.has('laeufer')) {
    for (const u of laeuferUrteile(spiel, ich)) {
      setze(u.feld, u.urteil === 'aktiv' ? FARBEN.gut : u.urteil === 'eingeschränkt' ? FARBEN.schlecht : FARBEN.neutral, 'laeufer')
    }
  }
  if (an.has('zentrum')) {
    for (const z of zentrumsKontrolle(spiel)) {
      const meine = ich === 'w' ? z.weiss - z.schwarz : z.schwarz - z.weiss
      setze(z.feld, meine > 0 ? FARBEN.gut : meine < 0 ? FARBEN.schlecht : FARBEN.neutral, 'zentrum')
    }
  }
  for (const [art, hell] of [['schwachHell', true], ['schwachDunkel', false]] as const) {
    if (!an.has(art)) continue
    for (const f of schwacheFelder(spiel, gegner, hell)) setze(f, FARBEN.gut, art)
    for (const f of schwacheFelder(spiel, ich, hell)) setze(f, FARBEN.schlecht, art)
  }
  if (an.has('diagonalen')) for (const f of offeneDiagonalen(spiel)) setze(f, FARBEN.weg, 'diagonalen')
  return karte
}
