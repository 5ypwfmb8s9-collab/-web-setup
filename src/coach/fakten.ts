// Fakten zu einem Zug, direkt aus der Stellung berechnet. Jeder Fakt ist eine Satzaussage
// ohne Subjekt („entwickelt den Springer“) und passt hinter den Zug: „Sf3 entwickelt den Springer.“
// Der Coach formuliert daraus Sätze, und die KI-Texte werden mit denselben Fakten gefüttert.
import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js'
import { aussenposten } from '../lernen/felder'
import { sanDeutsch } from '../game/notation'
import { WERT, beute, beuteTrotzSchach, mitZugrecht, tauschgewinn } from './material'
import { angriffAuf } from './nachteile'
import { andere, feldAus, linieVon as linie, reiheVon as reihe } from './profil'
import { DEINEM, DEINEN, DEM, DEN, DES, ZUM, liste, mehrzahl } from './sprache'
import { stilleFakten } from './stilleFakten'

export type FaktArt =
  | 'matt' | 'mattdrohung' | 'schach' | 'umwandlung' | 'gewinnt' | 'tausch' | 'zurueck' | 'opfer'
  | 'gabel' | 'fesselung' | 'abzug' | 'angriff' | 'rettet' | 'deckt' | 'abwehr' | 'rochade'
  | 'entwicklung' | 'zentrum' | 'oeffnet' | 'linie' | 'freibauer' | 'aussenposten' | 'verhindert'
  | 'luftloch' | 'koenig' | 'mobilitaet' | 'ruhig' | 'entfesselt' | 'fianchetto' | 'weicht'
  | 'struktur' | 'druck' | 'koenigsangriff' | 'raum' | 'stuetzt' | 'rochadeweg' | 'sturm' | 'schusslinie'
  | 'vorbereitet' | 'unterwegs' | 'schachschutz'

export interface Fakt {
  art: FaktArt
  /** Je höher, desto wichtiger. */
  gewicht: number
  text: string
  /** Betroffenes Feld, damit dieselbe Figur nicht zweimal im Satz steht. */
  feld?: string
}

const GRUNDFELDER: Record<Color, Partial<Record<PieceSymbol, string[]>>> = {
  w: { n: ['b1', 'g1'], b: ['c1', 'f1'] },
  b: { n: ['b8', 'g8'], b: ['c8', 'f8'] },
}
const ZENTRUM = ['d4', 'e4', 'd5', 'e5']
const DIAGONAL = [[1, 1], [1, -1], [-1, 1], [-1, -1]]
const GERADE = [[1, 0], [-1, 0], [0, 1], [0, -1]]

/** Erste und zweite Figur auf einem Strahl. */
function strahl(spiel: Chess, von: string, dl: number, dr: number) {
  const treffer: { feld: Square; figur: PieceSymbol; farbe: Color }[] = []
  for (let i = 1; i < 8 && treffer.length < 2; i++) {
    const feld = feldAus(linie(von) + dl * i, reihe(von) + dr * i)
    if (!feld) break
    const f = spiel.get(feld)
    if (f) treffer.push({ feld, figur: f.type, farbe: f.color })
  }
  return treffer
}

function strahlen(figur: PieceSymbol): number[][] {
  if (figur === 'b') return DIAGONAL
  if (figur === 'r') return GERADE
  if (figur === 'q') return [...DIAGONAL, ...GERADE]
  return []
}

/** Steht die Figur auf `feld` mit freier Sicht hinter der Figur auf `vorn`, die auf `ziel` wirkt? */
function dahinter(spiel: Chess, feld: Square, vorn: Square, ziel: Square): boolean {
  return strahlen(spiel.get(feld)?.type ?? 'p').some(([dl, dr]) => strahl(spiel, feld, dl, dr)[0]?.feld === vorn
    && strahlen(spiel.get(vorn)?.type ?? 'p').some(([l, r]) => l === dl && r === dr) && strahl(spiel, vorn, dl, dr)[0]?.feld === ziel)
}

/** Wie viele Felder eine Figur erreicht. */
function reichweite(spiel: Chess, feld: Square, farbe: Color): number {
  const brett = mitZugrecht(spiel, farbe)
  return brett ? brett.moves({ square: feld, verbose: false }).length : 0
}

export function hatFreibauer(spiel: Chess, feld: string, farbe: Color): boolean {
  for (const f of spiel.board().flat()) {
    if (!f || f.type !== 'p' || f.color === farbe) continue
    if (Math.abs(linie(f.square) - linie(feld)) > 1) continue
    if (farbe === 'w' ? reihe(f.square) > reihe(feld) : reihe(f.square) < reihe(feld)) return false
  }
  return true
}

interface Fesselung { fessler: Square; vorn: Square; figur: PieceSymbol; hinten: PieceSymbol }

/** Alle Fesselungen, die Figuren von `farbe` gerade ausüben. */
export function fesselungen(spiel: Chess, farbe: Color): Fesselung[] {
  const liste: Fesselung[] = []
  for (const f of spiel.board().flat()) {
    if (!f || f.color !== farbe) continue
    for (const [dl, dr] of strahlen(f.type)) {
      const [vorn, hinten] = strahl(spiel, f.square, dl, dr)
      if (!vorn || !hinten || vorn.farbe === farbe || hinten.farbe === farbe) continue
      if (WERT[hinten.figur] <= WERT[vorn.figur]) continue
      // Hinter der Figur muss etwas stehen, das wertvoller ist als der Fessler selbst.
      if (hinten.figur !== 'k' && WERT[hinten.figur] <= WERT[f.type]) continue
      if (vorn.figur === 'p' && hinten.figur !== 'k') continue
      liste.push({ fessler: f.square, vorn: vorn.feld, figur: vorn.figur, hinten: hinten.figur })
    }
  }
  return liste
}

/** Wie der Text die Figuren der Gegenseite nennt. */
export interface Anrede {
  den: Record<PieceSymbol, string>
  dem: Record<PieceSymbol, string>
  zum: Record<PieceSymbol, string>
  /** Zieht der Gegner der lesenden Person? */
  gegnerZieht: boolean
}
const EIGENER_ZUG: Anrede = { den: DEN, dem: DEM, zum: ZUM, gegnerZieht: false }
const ZU_DEINEM = Object.fromEntries(Object.entries(DEINEM).map(([k, v]) => [k, `zu ${v}`])) as Record<PieceSymbol, string>
const GEGNERZUG: Anrede = { den: DEINEN, dem: DEINEM, zum: ZU_DEINEM, gegnerZieht: true }

const speicher = new Map<string, Fakt[]>()
const SPEICHER_MAX = 500

/**
 * Alle belegbaren Fakten zu einem legalen Zug, wichtigste zuerst. Zieht der Gegner der lesenden
 * Person, heißen seine Ziele „deine Dame“ statt „die Dame“.
 */
export function zugFakten(vorher: Chess, zug: Move, vorzug?: { to: string; captured?: string } | null, gegnerZieht = false): Fakt[] {
  const schluessel = `${zug.before}|${zug.lan}|${vorzug?.captured ? vorzug.to : ''}|${gegnerZieht}`
  const bekannt = speicher.get(schluessel)
  if (bekannt) return bekannt
  const fakten = berechne(vorher, zug, vorzug ?? null, gegnerZieht ? GEGNERZUG : EIGENER_ZUG)
  if (speicher.size >= SPEICHER_MAX) speicher.delete(speicher.keys().next().value as string)
  speicher.set(schluessel, fakten)
  return fakten
}

/** Materialstand aus Sicht einer Seite in Bauernwerten. */
function materialstand(spiel: Chess, farbe: Color): number {
  return spiel.board().flat().reduce((s, f) => s + (!f || f.type === 'k' ? 0 : f.color === farbe ? WERT[f.type] : -WERT[f.type]), 0)
}

function berechne(vorher: Chess, zug: Move, vorzug: { to: string; captured?: string } | null, sie: Anrede): Fakt[] {
  const fakten: Fakt[] = []
  const farbe = zug.color
  const gegner = andere(farbe)
  const nachher = new Chess(zug.after)
  const dazu = (art: FaktArt, gewicht: number, text: string, feld?: string) => fakten.push({ art, gewicht, text, ...(feld ? { feld } : {}) })
  const figurJetzt = zug.promotion ?? zug.piece

  // --- Matt, Schach, Umwandlung ---
  if (nachher.isCheckmate()) {
    dazu('matt', 1000, 'setzt matt')
    return fakten
  }
  const inSchach = nachher.isCheck()
  if (inSchach) {
    const koenig = nachher.board().flat().find((f) => f?.type === 'k' && f.color === gegner)
    const geber = koenig ? nachher.attackers(koenig.square, farbe) : []
    if (geber.length > 1) dazu('schach', 62, 'gibt Doppelschach')
    else if (geber[0] && geber[0] !== zug.to && !zug.isKingsideCastle() && !zug.isQueensideCastle()) {
      dazu('schach', 60, `gibt Abzugsschach mit ${DEM[nachher.get(geber[0])?.type ?? 'b']}`)
    } else dazu('schach', 42, 'gibt Schach')
  }
  if (zug.promotion) dazu('umwandlung', 95, `verwandelt den Bauern in ${zug.promotion === 'q' ? 'eine Dame' : `einen ${{ r: 'Turm', b: 'Läufer', n: 'Springer' }[zug.promotion as 'r' | 'b' | 'n']}`}`)

  // --- Schlagen: Gewinn, Tausch oder Opfer ---
  const zurueck = tauschgewinn(new Chess(zug.after), zug.to as Square)
  if (zug.captured) {
    const netto = WERT[zug.captured] - zurueck
    const ort = `${sie.den[zug.captured]} auf ${zug.isEnPassant() ? `${zug.to[0]}${zug.from[1]}` : zug.to}`
    if (vorzug?.captured && vorzug.to === zug.to) dazu('zurueck', 50, `schlägt auf ${zug.to} zurück`)
    else if (zurueck === 0 && materialstand(vorher, farbe) === -WERT[zug.captured]) dazu('zurueck', 62, `schlägt ${ort} und gleicht das Material wieder aus`)
    else if (netto > 0 && zurueck === 0) dazu('gewinnt', 78 + WERT[zug.captured], `gewinnt ${ort}`)
    else if (netto > 0) dazu('gewinnt', 76 + netto, `schlägt ${ort} und gewinnt dabei Material`)
    else if (netto === 0 && zug.captured === zug.piece) dazu('tausch', 40, `tauscht die ${mehrzahl(zug.piece)}`)
    else if (netto === 0) dazu('tausch', 40, `tauscht ${DEN[zug.piece]} gegen ${ort}`)
    else dazu('opfer', 80, `schlägt ${ort} und opfert dafür ${DEN[zug.piece]}`)
  } else if (zurueck > 0 && zug.piece !== 'k') {
    dazu('opfer', figurJetzt === 'p' ? 25 : 72, `stellt ${DEN[figurJetzt]} auf ${zug.to} zum Schlagen hin`)
  }

  // --- Neue Drohungen: Was könnte ich als Nächstes gewinnen, das vorher nicht ging? ---
  const steht = zurueck === 0
  const vorherBeute = new Set((inSchach ? beuteTrotzSchach(vorher, farbe) : beute(vorher, farbe)).map((b) => b.feld))
  const neu = (inSchach ? beuteTrotzSchach(nachher, farbe) : beute(nachher, farbe)).filter((b) => !vorherBeute.has(b.feld))
  const vomZug = neu.filter((b) => nachher.attackers(b.feld, farbe).includes(zug.to as Square))
  const lohnend = vomZug.filter((b) => b.gewinn >= 2 || b.figur !== 'p')
  const koenigFeld = nachher.board().flat().find((f) => f?.type === 'k' && f.color === gegner)?.square
  const greiftKoenig = Boolean(inSchach && koenigFeld && nachher.attackers(koenigFeld, farbe).includes(zug.to as Square))
  if (steht && greiftKoenig && lohnend.length > 0 && !nachher.attackers(zug.to as Square, gegner).some((a) => nachher.get(a)?.type === lohnend[0].figur && a === lohnend[0].feld)) {
    const z = lohnend[0]
    // Springer, Bauer und Läufer „gabeln“, bei Dame und Turm ist es ein Doppelangriff.
    if (['n', 'p', 'b'].includes(figurJetzt)) dazu('gabel', 90 + WERT[z.figur], `gabelt ${sie.den.k} und ${sie.den[z.figur]} auf ${z.feld}`)
    else dazu('angriff', 47 + z.gewinn, `greift ${sie.den[z.figur]} auf ${z.feld} an`, z.feld)
  } else if (steht && lohnend.length >= 2) {
    dazu('gabel', 84, `greift gleichzeitig ${liste(lohnend.slice(0, 2).map((b) => `${sie.den[b.figur]} auf ${b.feld}`))} an`)
  } else if (steht && !inSchach && vomZug.length > 0) {
    const b = vomZug[0]
    dazu('angriff', (b.figur === 'p' ? 30 : 46) + b.gewinn, `greift ${sie.den[b.figur]} auf ${b.feld} an`, b.feld)
  }
  // Beute, die nicht die gezogene Figur selbst angreift: Sie hat einen Weg geöffnet, eine Deckung
  // geschlagen oder sich hinter den Angreifer gestellt.
  const abzug = neu.find((b) => !nachher.attackers(b.feld, farbe).includes(zug.to as Square))
  if (abzug) {
    const vorherDa = vorher.attackers(abzug.feld, farbe)
    const angreifer = nachher.attackers(abzug.feld, farbe).map((feld) => ({ feld, typ: nachher.get(feld)!.type }))
    const helfer = angreifer.find((a) => !vorherDa.includes(a.feld) && strahlen(a.typ).length > 0)
    const vorn = angreifer.find((a) => vorherDa.includes(a.feld) && dahinter(nachher, zug.to as Square, a.feld, abzug.feld))
    if (helfer) dazu('abzug', 44 + abzug.gewinn * 2, `öffnet ${DEM[helfer.typ]} auf ${helfer.feld} den Weg ${sie.zum[abzug.figur]} auf ${abzug.feld}`)
    else if (zug.captured && !zug.isEnPassant() && vorher.attackers(abzug.feld, gegner).includes(zug.to as Square)) dazu('druck', 20 + abzug.gewinn, `nimmt ${sie.dem[abzug.figur]} auf ${abzug.feld} die Deckung`, abzug.feld)
    else if (vorn) dazu('druck', 38 + abzug.gewinn, `greift zusammen mit ${DEM[vorn.typ]} auf ${vorn.feld} ${sie.den[abzug.figur]} auf ${abzug.feld} an`, abzug.feld)
  }
  if (!inSchach) {
    const nochmal = mitZugrecht(nachher, farbe)
    const vorherMatt = vorher.moves().some((m) => m.endsWith('#'))
    const mattzug = !vorherMatt && nochmal ? nochmal.moves().find((m) => m.endsWith('#')) : undefined
    if (mattzug) dazu('mattdrohung', 74, 'droht Matt im nächsten Zug')
  }

  // --- Fesselung: neue ausüben, eigene lösen ---
  const alteFesselungen = new Set(fesselungen(vorher, farbe).map((f) => f.vorn))
  const neueFesselung = fesselungen(nachher, farbe).find((f) => !alteFesselungen.has(f.vorn))
  if (neueFesselung) {
    dazu('fesselung', neueFesselung.figur === 'p' ? 33 : 58, `fesselt ${sie.den[neueFesselung.figur]} auf ${neueFesselung.vorn} an ${sie.den[neueFesselung.hinten]}`, neueFesselung.vorn)
  }
  const nochGefesselt = new Set(fesselungen(nachher, gegner).map((f) => f.vorn))
  const geloest = fesselungen(vorher, gegner).find(
    (f) => f.figur !== 'p' && f.vorn !== zug.from && !nochGefesselt.has(f.vorn) && nachher.get(f.vorn)?.color === farbe,
  )
  if (geloest && !zug.captured) dazu('entfesselt', 35, `löst die Fesselung ${DES[geloest.figur]} auf ${geloest.vorn}`)

  // --- Verteidigen ---
  if (vorher.isCheck()) {
    if (zug.piece === 'k' && !zug.captured) dazu('abwehr', 52, 'bringt den König aus dem Schach')
    else if (!zug.captured) dazu('abwehr', 53, 'stellt sich zwischen den König und den Angreifer')
    else dazu('abwehr', 54, 'beseitigt den Angreifer')
  } else {
    const bedroht = beute(vorher, gegner)
    const nochBedroht = new Set(beute(nachher, gegner).map((b) => b.feld))
    const selbst = bedroht.find((b) => b.feld === zug.from)
    if (selbst && steht && !zug.captured) dazu('rettet', 50 + selbst.gewinn, `bringt ${DEN[zug.piece]} in Sicherheit`)
    const gerettet = bedroht.find((b) => b.feld !== zug.from && !nochBedroht.has(b.feld) && nachher.get(b.feld)?.color === farbe)
    const deckt = gerettet ? nachher.attackers(gerettet.feld, farbe).includes(zug.to as Square) : false
    // Bei Schach kann der Gegner gerade nicht schlagen, und beim Zurückschlagen ist der Angreifer ohnehin weg.
    if (gerettet && (deckt || !inSchach) && !fakten.some((f) => f.art === 'zurueck')) {
      dazu('deckt', 48 + gerettet.gewinn, `${deckt ? 'deckt' : 'schützt'} ${DEN[gerettet.figur]} auf ${gerettet.feld}`, gerettet.feld)
    }
  }

  // --- Entwicklung, König, Zentrum ---
  if (zug.isKingsideCastle() || zug.isQueensideCastle()) {
    dazu('rochade', 57, 'bringt den König in Sicherheit und den Turm ins Spiel')
  }
  const zentral = ZENTRUM.filter((z) => nachher.attackers(z as Square, farbe).includes(zug.to as Square))
  if (GRUNDFELDER[farbe][zug.piece]?.includes(zug.from) && reihe(zug.to) !== (farbe === 'w' ? 1 : 8)) {
    dazu('entwicklung', 32, `entwickelt ${DEN[zug.piece]}`)
    if (zentral.length > 0) dazu('zentrum', 24, `kontrolliert ${liste(zentral)}`)
  } else if (ZENTRUM.includes(zug.to) && !zug.captured) {
    dazu('zentrum', 28, zug.piece === 'p' ? 'besetzt das Zentrum' : `stellt ${DEN[zug.piece]} ins Zentrum`)
  } else if (zug.piece === 'p' && zentral.length > 0 && !zug.captured && ['c', 'f', 'd', 'e'].includes(zug.to[0])) {
    const besetzt = zentral.filter((z) => nachher.get(z as Square)?.color === gegner)
    if (besetzt.length > 0) dazu('zentrum', 22, `greift das Zentrum auf ${liste(besetzt)} an`, besetzt[0])
    else {
      // Stützen kann man nur, was dort schon steht. Um ein leeres Feld wird gekämpft.
      const eigene = zentral.filter((z) => nachher.get(z as Square)?.color === farbe)
      if (eigene.length > 0) dazu('zentrum', 20, `stützt das Zentrum auf ${liste(eigene)}`, eigene[0])
      else dazu('zentrum', 20, `kämpft um ${zentral.length > 1 ? 'die Zentrumsfelder' : 'das Zentrumsfeld'} ${liste(zentral)}`)
    }
  }
  if (zug.piece === 'p') {
    const frei = vorher.board().flat().filter((f) => {
      if (!f || f.color !== farbe || strahlen(f.type).length === 0 || f.type === 'r') return false
      return reichweite(vorher, f.square, farbe) === 0 && reichweite(nachher, f.square, farbe) > 0
    })
    if (frei.length > 0) dazu('oeffnet', 22, `macht ${liste(frei.map((f) => `${DEM[f!.type]} auf ${f!.square}`))} den Weg frei`)
    if (!zug.captured && !zug.promotion && hatFreibauer(nachher, zug.to, farbe)) {
      const rest = farbe === 'w' ? 8 - reihe(zug.to) : reihe(zug.to) - 1
      if (rest <= 4) dazu('freibauer', 34 + (4 - rest) * 8, `rückt den Freibauern vor (noch ${rest === 1 ? 'ein Feld' : `${rest} Felder`} bis zur Umwandlung)`)
    }
    // Nimmt der Bauer einer gegnerischen Leichtfigur ein Feld weg, auf das sie wollte?
    const gegnerAmZug = mitZugrecht(vorher, gegner)
    const kontrolliert = [linie(zug.to) - 1, linie(zug.to) + 1].map((l) => feldAus(l, reihe(zug.to) + (farbe === 'w' ? 1 : -1)))
    for (const feld of kontrolliert) {
      if (!feld || !gegnerAmZug || vorher.get(feld) || vorher.attackers(feld, farbe).some((a) => vorher.get(a)?.type === 'p')) continue
      // Eine Figur, die dieser Bauer gerade schlägt, will nirgends mehr hin.
      const besucher = vorher.attackers(feld, gegner).filter((a) => a !== zug.to).map((a) => vorher.get(a)?.type).find((t) => t === 'b' || t === 'n')
      const inDerNaehe = farbe === 'w' ? reihe(feld) <= 5 : reihe(feld) >= 4
      if (besucher && inDerNaehe) {
        dazu('verhindert', 26, `nimmt ${sie.gegnerZieht ? DEINEM[besucher] : `${DEM[besucher]} des Gegners`} das Feld ${feld}`)
        break
      }
    }
    const heim = farbe === 'w' ? 1 : 8
    const laeuferfeld = zug.from[0] === 'b' ? `c${heim}` : zug.from[0] === 'g' ? `f${heim}` : null
    const platz = `${zug.from[0]}${farbe === 'w' ? 2 : 7}`
    if (laeuferfeld && zug.from === platz && !zug.captured && vorher.get(laeuferfeld as Square)?.type === 'b' && vorher.get(laeuferfeld as Square)?.color === farbe) {
      dazu('fianchetto', 19, `macht dem Läufer das Feld ${platz} frei`)
    }
    const eigenerKoenig = vorher.board().flat().find((f) => f?.type === 'k' && f.color === farbe)?.square
    const grund = farbe === 'w' ? 1 : 8
    if (eigenerKoenig && reihe(eigenerKoenig) === grund && Math.abs(linie(eigenerKoenig) - linie(zug.from)) <= 1 && ['a', 'b', 'c', 'g', 'h'].includes(eigenerKoenig[0])) {
      const vorn = [-1, 0, 1].map((d) => feldAus(linie(eigenerKoenig) + d, grund + (farbe === 'w' ? 1 : -1))).filter(Boolean) as Square[]
      if (vorn.every((f) => vorher.get(f)?.type === 'p' && vorher.get(f)?.color === farbe)) dazu('luftloch', 18, 'schafft dem König ein Luftloch')
    }
  }

  // --- Türme, Springer, König im Endspiel ---
  if (zug.piece === 'r' && !zug.captured) {
    const bauern = nachher.board().flat().filter((f) => f?.type === 'p' && f.square[0] === zug.to[0])
    const neueLinie = zug.from[0] !== zug.to[0]
    if (neueLinie && bauern.length === 0) dazu('linie', 36, `stellt den Turm auf die offene ${zug.to[0]}-Linie`)
    else if (neueLinie && bauern.every((f) => f!.color === gegner)) dazu('linie', 27, `stellt den Turm auf die halboffene ${zug.to[0]}-Linie`)
    if (reihe(zug.to) === (farbe === 'w' ? 7 : 2)) dazu('linie', 38, `dringt mit dem Turm auf die ${farbe === 'w' ? 'siebte' : 'zweite'} Reihe ein`)
  }
  if (zug.piece === 'n' && aussenposten(nachher).some((a) => a.feld === zug.to && a.farbe === farbe)) {
    dazu('aussenposten', 37, `stellt den Springer auf den Außenposten ${zug.to}`)
  }
  if (zug.piece === 'k' && !vorher.isCheck() && !zug.isKingsideCastle() && !zug.isQueensideCastle()) {
    const schwere = nachher.board().flat().filter((f) => f && f.type !== 'k' && f.type !== 'p').length
    const abstand = (f: string) => Math.max(Math.abs(linie(f) - 3.5), Math.abs(reihe(f) - 4.5))
    if (schwere <= 4 && abstand(zug.to) < abstand(zug.from)) dazu('koenig', 30, 'aktiviert den König für das Endspiel')
  }

  const stille = stilleFakten(vorher, nachher, zug, sie)
  for (const f of stille) if (!fakten.some((x) => x.art === f.art)) fakten.push(f)

  // --- Nichts Greifbares: vorausschauend weggezogen, bessere Reichweite oder ruhiger Zug ---
  if (fakten.every((f) => f.art === 'schusslinie') && (zug.piece === 'q' || zug.piece === 'r')) {
    const angriff = angriffAuf(vorher, zug.from as Square, gegner)
    const nochmal = angriff && mitZugrecht(nachher, gegner)?.moves({ verbose: true }).find((m) => m.lan === angriff.lan)
    if (angriff && !(nochmal && new Chess(nochmal.after).attackers(zug.to as Square, gegner).includes(nochmal.to as Square))) {
      dazu('weicht', 23, `weicht dem Angriff ${sanDeutsch(angriff.san)} aus`)
    }
  }
  if (fakten.length === 0) {
    const jetzt = reichweite(nachher, zug.to as Square, farbe)
    const davor = reichweite(vorher, zug.from as Square, farbe)
    if (zug.piece !== 'p' && zug.piece !== 'k' && jetzt > davor) {
      dazu('mobilitaet', 8, `gibt ${DEM[zug.piece]} mehr Reichweite (${jetzt} statt ${davor} Felder)`)
    } else dazu('ruhig', 1, 'ist ein ruhiger Zug ohne direkte Drohung')
  }
  return fakten.sort((a, b) => b.gewicht - a.gewicht)
}

/** Was der Zug tut, steht im Satz vor dem, was er bewirkt. */
const HANDLUNG = new Set<FaktArt>([
  'matt', 'umwandlung', 'gewinnt', 'zurueck', 'tausch', 'opfer', 'abwehr', 'rochade', 'entwicklung', 'zentrum', 'linie', 'aussenposten', 'freibauer', 'koenig',
])

const felderIn = (text: string): string[] => text.match(/\b[a-h][1-8]\b/g) ?? []

/** Nennt der Fakt nur ein Feld, um das es im Satz schon geht? */
function wiederholt(f: Fakt, gewaehlt: Fakt[]): boolean {
  const schon = new Set(gewaehlt.flatMap((g) => felderIn(g.text)))
  const felder = felderIn(f.text)
  return felder.length > 0 && ['zentrum', 'verhindert', 'stuetzt'].includes(f.art) && felder.every((x) => schon.has(x))
}

/** Die wichtigsten Fakten als eine Satzaussage, z. B. „entwickelt den Springer und greift den Bauern auf e5 an“. */
export function faktenSatz(fakten: Fakt[], anzahlMax = 2): string {
  const gewaehlt: Fakt[] = []
  for (const f of fakten) {
    if (gewaehlt.length >= anzahlMax) break
    // „… und gewinnt dabei Material“ ist schon ein vollständiger Satz.
    if (gewaehlt[0] && ['gewinnt', 'opfer', 'rochade'].includes(gewaehlt[0].art) && gewaehlt[0].text.includes(' und ')) break
    if (gewaehlt.some((g) => g.art === f.art || g.text === f.text || (g.feld && g.feld === f.feld) || (g.art === 'oeffnet' && f.art === 'fianchetto'))) continue
    if (wiederholt(f, gewaehlt)) continue
    // Unwichtiges nicht an einen starken Fakt anhängen.
    if (gewaehlt[0] && gewaehlt[0].gewicht >= 70 && f.gewicht < 30) continue
    gewaehlt.push(f)
  }
  // „… und erlaubt dem Gegner, den Turm auf h8 zu schlagen“ gehört ans Ende.
  const rang = (f: Fakt) => (HANDLUNG.has(f.art) && !f.text.startsWith('erlaubt') ? 0 : 1)
  const teile = gewaehlt.sort((a, b) => rang(a) - rang(b)).map((f) => f.text)
  // Zwei Ziele, ein Verb: „greift den Springer auf c6 und den Bauern auf e5 an“.
  const ziele = teile.map((t) => /^greift (?!gleichzeitig)([^,]+) an(, .+)?$/.exec(t))
  if (teile.length === 2 && ziele[0] && ziele[1] && !ziele[0][2]) return `greift ${ziele[0][1]} und ${ziele[1][1]} an${ziele[1][2] ?? ''}`
  // Dieselbe Figur, dasselbe Verb: „stellt den Turm ins Zentrum und auf die offene d-Linie“.
  const anfang = teile.map((t) => /^stellt (?:den|die) \S+ (?=ins |auf |zum )/.exec(t)?.[0])
  if (teile.length === 2 && anfang[0] && anfang[0] === anfang[1]) return `${teile[0]} und ${teile[1].slice(anfang[0].length)}`
  // „schlägt … und opfert … und gibt Schach“ liest sich besser als Aufzählung.
  return liste(teile.length > 1 ? teile.flatMap((t) => t.split(/ und (?=gleicht |opfert )/)) : teile)
}

/** Dieselbe Aussage als eigener Satz: „Entwickelt den Springer und greift den Bauern auf e5 an.“ */
export function alsSatz(fakten: Fakt[], anzahlMax = 2): string {
  const satz = faktenSatz(fakten, anzahlMax).replace(/^ist ein /, 'ein ')
  return satz ? `${satz[0].toUpperCase()}${satz.slice(1)}.` : ''
}
