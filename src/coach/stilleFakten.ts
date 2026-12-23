// Was ruhige Züge bewirken: Bauernstruktur, Königsangriff, Raum, Halt für eigene Figuren,
// Vorbereitung der Rochade. Diese Gründe stehen hinter den meisten starken Zügen, die weder
// schlagen noch drohen. Auch hier gilt: nur was sich auf dem Brett nachzählen lässt.
import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js'
import { sanDeutsch } from '../game/notation'
import { fesselungen, type Anrede, type Fakt, type FaktArt } from './fakten'
import { WERT, mitZugrecht, tauschgewinn } from './material'
import { andere, bauernVon, bauernstruktur, eigeneReihe, feldAus, linieVon, reiheVon } from './profil'
import { DEN, DES, liste } from './sprache'

const RICHTUNGEN = [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]]

/** Eine gegnerische Linienfigur, die über genau eine andere Figur hinweg auf das Feld zielt. */
function schusslinie(spiel: Chess, feld: Square, gegner: Color): { feld: Square; figur: PieceSymbol } | null {
  for (const [dl, dr] of RICHTUNGEN) {
    const schraeg = dl !== 0 && dr !== 0
    let dazwischen = 0
    for (let i = 1; i < 8; i++) {
      const f = feldAus(linieVon(feld) + dl * i, reiheVon(feld) + dr * i)
      if (!f) break
      const x = spiel.get(f)
      if (!x) continue
      if (dazwischen === 1 && x.color === gegner && (x.type === (schraeg ? 'b' : 'r') || x.type === 'q')) return { feld: f, figur: x.type }
      if (++dazwischen > 1) break
    }
  }
  return null
}

const nachbarn = (feld: Square) => RICHTUNGEN.map(([l, r]) => feldAus(linieVon(feld) + l, reiheVon(feld) + r)).filter((f) => f !== null)

function koenigVon(spiel: Chess, farbe: Color): Square {
  return spiel.board().flat().find((f) => f?.type === 'k' && f.color === farbe)!.square
}

/** Sind die Türme auf der Grundreihe verbunden, also ohne Figur dazwischen? */
function verbunden(spiel: Chess, farbe: Color): boolean {
  const r = farbe === 'w' ? 1 : 8
  const reihe = [0, 1, 2, 3, 4, 5, 6, 7].map((l) => spiel.get(feldAus(l, r) as Square))
  const tuerme = reihe.flatMap((f, i) => (f?.type === 'r' && f.color === farbe ? [i] : []))
  return tuerme.length === 2 && reihe.slice(tuerme[0] + 1, tuerme[1]).every((f) => !f)
}

export function stilleFakten(vorher: Chess, nachher: Chess, zug: Move, sie: Anrede): Fakt[] {
  const fakten: Fakt[] = []
  const farbe = zug.color
  const gegner = andere(farbe)
  const ziel = zug.to as Square
  const dazu = (art: FaktArt, gewicht: number, text: string, feld?: string) => fakten.push({ art, gewicht, text, ...(feld ? { feld } : {}) })
  const rochade = zug.isKingsideCastle() || zug.isQueensideCastle()
  const ihrKoenig = koenigVon(nachher, gegner)
  const mitDamen = nachher.board().flat().some((f) => f?.type === 'q' && f.color === farbe)

  // Kann der Gegner nur mit Bauern zurückschlagen, ist die neue Bauernstruktur absehbar.
  if (zug.captured && zug.piece !== 'p') {
    const schlaeger = nachher.attackers(ziel, gegner)
    if (schlaeger.length > 0 && schlaeger.every((f) => nachher.get(f)?.type === 'p')) {
      const eigene = bauernVon(nachher, farbe)
      const vorherDoppelt = bauernstruktur(gegner, bauernVon(nachher, gegner), eigene).doppelt
      const danach = schlaeger.map((von) => bauernstruktur(gegner, [...bauernVon(nachher, gegner).filter((b) => b !== von), ziel], eigene).doppelt.filter((l) => !vorherDoppelt.includes(l)))
      if (danach.every((d) => d.length > 0)) dazu('struktur', 39, `gibt ${sie.gegnerZieht ? 'dir' : 'dem Gegner'} einen Doppelbauern auf der ${danach[0][0]}-Linie`)
    }
  }

  // Zweiter Angriff auf eine Figur, die ohnehin nicht wegkann.
  const gefesselt = fesselungen(nachher, farbe).find((f) =>
    f.fessler !== ziel && (f.figur !== 'p' || f.hinten === 'k') &&
    nachher.attackers(f.vorn, farbe).includes(ziel) && !vorher.attackers(f.vorn, farbe).includes(zug.from as Square))
  if (gefesselt) dazu('druck', 45, `greift ${sie.den[gefesselt.figur].replace(/ (?=\S+$)/, gefesselt.figur === 'q' ? ' gefesselte ' : ' gefesselten ')} auf ${gefesselt.vorn} noch einmal an`, gefesselt.vorn)

  // Angriff auf einen Verteidiger: Fällt er weg, ist das zu holen, was er bisher deckt.
  const amZug = zug.piece !== 'k' && !nachher.isCheck() ? mitZugrecht(nachher, farbe) : null
  if (amZug) {
    for (const x of nachher.board().flat()) {
      if (!x || x.color !== gegner || x.type === 'p' || x.type === 'k' || WERT[zug.piece] > WERT[x.type]) continue
      if (!nachher.attackers(x.square, farbe).includes(ziel) || vorher.attackers(x.square, farbe).includes(zug.from as Square)) continue
      const ohne = new Chess(amZug.fen())
      ohne.remove(x.square)
      const gedeckt = nachher.board().flat().find((y) => y && y.color === gegner && y.type !== 'k' && y.square !== x.square
        && nachher.attackers(y.square, farbe).length > 0 && nachher.attackers(y.square, gegner).includes(x.square)
        && tauschgewinn(amZug, y.square) <= 0 && tauschgewinn(ohne, y.square) > 0)
      if (gedeckt) {
        dazu('druck', 28, `greift ${sie.den[x.type]} auf ${x.square} an, ${x.type === 'q' ? 'die' : 'der'} ${sie.den[gedeckt.type]} auf ${gedeckt.square} deckt`, x.square)
        break
      }
    }
  }

  // Schwere Figuren auf einer Linie, verbundene Türme.
  if ((zug.piece === 'r' || zug.piece === 'q') && !zug.captured && zug.from[0] !== zug.to[0]) {
    const partner = nachher.board().flat().find((f) => {
      if (!f || f.color !== farbe || f.type !== 'r' || f.square === ziel || f.square[0] !== ziel[0]) return false
      const [a, b] = [reiheVon(f.square), reiheVon(ziel)].sort((x, y) => x - y)
      for (let r = a + 1; r < b; r++) if (nachher.get((ziel[0] + r) as Square)) return false
      return true
    })
    const versperrt = bauernVon(nachher, farbe).some((b) => b[0] === ziel[0] && eigeneReihe(b, farbe) > eigeneReihe(ziel, farbe))
    if (partner && !versperrt) dazu('linie', 37, zug.piece === 'r' ? `verdoppelt die Türme auf der ${ziel[0]}-Linie` : `stellt die Dame zum Turm auf die ${ziel[0]}-Linie`)
  }
  if (!rochade && zug.piece !== 'r' && verbunden(nachher, farbe) && !verbunden(vorher, farbe)) dazu('linie', 21, 'verbindet die Türme')

  // Weg für die kurze oder lange Rochade.
  const rechte = nachher.getCastlingRights(farbe)
  const r = farbe === 'w' ? 1 : 8
  const frei = (spiel: Chess, felder: string[]) => felder.every((l) => !spiel.get((l + r) as Square))
  if (zug.piece !== 'k' && zug.piece !== 'r') {
    if (rechte.k && frei(nachher, ['f', 'g']) && !frei(vorher, ['f', 'g'])) dazu('rochadeweg', 23, 'macht den Weg für die kurze Rochade frei')
    else if (rechte.q && frei(nachher, ['b', 'c', 'd']) && !frei(vorher, ['b', 'c', 'd'])) dazu('rochadeweg', 20, 'macht den Weg für die lange Rochade frei')
  }

  // Figuren und Bauern gegen den gegnerischen König. Ohne Dame ist das selten ein Angriff.
  if (mitDamen && !nachher.isCheck() && !rochade) {
    if (zug.piece === 'p') {
      const amFluegel = Math.abs(linieVon(ziel) - linieVon(ihrKoenig)) <= 1 && 'abcfgh'.includes(ihrKoenig[0])
      const eigenerKoenig = koenigVon(nachher, farbe)
      if (amFluegel && !zug.captured && [4, 5, 6].includes(eigeneReihe(ziel, farbe)) && Math.abs(linieVon(eigenerKoenig) - linieVon(ziel)) >= 3) {
        dazu('sturm', 21, `schiebt den Bauern gegen ${sie.gegnerZieht ? 'deinen' : 'den gegnerischen'} König vor`)
      }
    } else if (zug.piece !== 'k' && !zug.captured) {
      const alt = new Set(nachbarn(ihrKoenig).filter((f) => vorher.attackers(f, farbe).includes(zug.from as Square)))
      const neu = nachbarn(ihrKoenig).filter((f) => !alt.has(f) && nachher.attackers(f, farbe).includes(ziel))
      const weg = nachher.attackers(ziel, gegner).some((a) => WERT[nachher.get(a)?.type ?? 'k'] <= WERT[zug.piece])
      if (neu.length > 0 && !weg && 'abcgh'.includes(ihrKoenig[0])) {
        dazu('koenigsangriff', 21 + neu.length, `zielt auf ${liste(neu.slice(0, 2))} neben ${sie.gegnerZieht ? 'deinem' : 'dem gegnerischen'} König`, neu.length === 1 ? neu[0] : undefined)
      }
    }
  }

  // König oder Dame verlassen die Linie einer gegnerischen Figur.
  if ((zug.piece === 'k' || zug.piece === 'q') && !rochade && !zug.captured && !vorher.isCheck()) {
    const war = schusslinie(vorher, zug.from as Square, gegner)
    if (war && WERT[war.figur] < WERT[zug.piece] && !schusslinie(nachher, ziel, gegner) && nachher.get(war.feld)) {
      dazu('schusslinie', 19, `nimmt ${DEN[zug.piece]} aus der Schusslinie ${DES[war.figur]} auf ${war.feld}`)
    }
  }

  // Der König geht einem Schach aus dem Weg, das der Gegner sonst ungestraft geben könnte.
  if (zug.piece === 'k' && !rochade && !zug.captured && !vorher.isCheck()) {
    const drohte = mitZugrecht(vorher, gegner)?.moves({ verbose: true }).find((m) => m.san.includes('+') && m.to !== zug.to && tauschgewinn(new Chess(m.after), m.to) === 0)
    const jetzt = drohte && mitZugrecht(nachher, gegner)?.moves({ verbose: true }).find((m) => m.lan === drohte.lan)
    if (drohte && jetzt && !jetzt.san.includes('+')) dazu('schachschutz', 16, `beugt dem Schach ${sanDeutsch(drohte.san)} vor`)
  }

  // Zusätzlicher Halt für Figuren, die der Gegner angreift.
  if (!rochade && zug.piece !== 'k') {
    const gestuetzt = nachher.board().flat()
      .filter((f) => f && f.color === farbe && f.type !== 'k' && f.square !== ziel
        && nachher.attackers(f.square, gegner).length > 0
        && nachher.attackers(f.square, farbe).includes(ziel) && !vorher.attackers(f.square, farbe).includes(zug.from as Square))
      .sort((a, b) => WERT[b!.type] - WERT[a!.type])[0]
    if (gestuetzt) dazu('stuetzt', 14, `gibt ${{ p: 'dem Bauern', n: 'dem Springer', b: 'dem Läufer', r: 'dem Turm', q: 'der Dame', k: 'dem König' }[gestuetzt.type]} auf ${gestuetzt.square} mehr Halt`, gestuetzt.square)
  }

  if (zug.piece === 'p' && !zug.captured && !zug.promotion && [4, 5].includes(eigeneReihe(ziel, farbe)) && 'abcfgh'.includes(ziel[0])) {
    dazu('raum', 12, `gewinnt Raum am ${'abc'.includes(ziel[0]) ? 'Damenflügel' : 'Königsflügel'}`)
  }
  return fakten
}
