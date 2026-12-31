// Warum war die Taktik möglich? Eine Kombination fällt nicht vom Himmel: Vorher war eine Figur
// ungedeckt, ein Verteidiger überlastet oder der König eingesperrt. Diese Schwächen stehen schon in
// der Ausgangsstellung und lassen sich dort nachrechnen. Wer sie erkennt, findet die Taktik selbst.
import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js'
import { WERT, tauschgewinn } from '../coach/material'
import { andere, eigeneReihe, feldAus, linieVon, profil, reiheVon } from '../coach/profil'
import { DEN, DER, NAME, gross, liste } from '../coach/sprache'
import { sanDeutsch } from '../game/notation'
import type { Thema } from './themen'

export interface Ursache {
  text: string
  /** Felder, an denen man es in der Ausgangsstellung sieht. */
  felder: Square[]
}

interface Lage {
  /** Stellung vor dem ersten Zug der Lösung. */
  vor: Chess
  ich: Color
  gegner: Color
  loesung: Move[]
  /** Eigene Züge der Lösung. */
  eigene: Move[]
  /** Der letzte Zug des Gegners vor der Aufgabe. */
  fehler: Move
  koenig: Square
}

interface Fund extends Ursache {
  gewicht: number
  /** Funde mit derselben Kennung sagen dasselbe. */
  art: string
}

const mit = (typ: PieceSymbol, feld: string) => `${DER[typ]} auf ${feld}`
const steht = (l: Lage, feld: Square) => l.vor.get(feld)
const ZAHL = ['kein', 'ein', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht']

interface Stueck {
  /** Wo die Figur vor der Kombination stand. */
  feld: Square
  typ: PieceSymbol
  /** Wer sie schlägt. */
  durch: PieceSymbol
  /** Sie wurde geschlagen, ohne vorher gezogen zu haben. */
  amPlatz: boolean
}

/** Figuren des Gegners, die in der Lösung fallen, die wertvollste zuerst. */
function beuteStuecke(l: Lage): Stueck[] {
  const weg = new Map<Square, Square>()
  const funde: Stueck[] = []
  for (const z of l.loesung) {
    if (z.color === l.gegner) weg.set(z.to, weg.get(z.from) ?? z.from)
    else if (z.captured) funde.push({ feld: weg.get(z.to) ?? z.to, typ: z.captured, durch: z.piece, amPlatz: !weg.has(z.to) })
  }
  return funde.filter((f) => steht(l, f.feld)?.color === l.gegner && steht(l, f.feld)?.type === f.typ).sort((a, b) => WERT[b.typ] - WERT[a.typ])
}

/** Hat der letzte Zug des Gegners die Taktik erst erlaubt? */
function fehlzug(l: Lage): Fund[] {
  const { fehler } = l
  const davor = new Chess(fehler.before)
  const san = sanDeutsch(fehler.san)
  const funde: Fund[] = []
  const ersteBeute = l.eigene[0].captured ? l.eigene[0].to : null
  if (ersteBeute === fehler.to && !fehler.captured && tauschgewinn(new Chess(l.vor.fen()), fehler.to) > 0) {
    funde.push({
      art: 'fehlzug', gewicht: 9, felder: [fehler.to],
      text: `Der Gegner hat ${DEN[l.eigene[0].captured!]} gerade erst nach ${fehler.to} gestellt. Dort ist ${fehler.piece === 'q' ? 'sie' : 'er'} ${l.vor.attackers(fehler.to, l.gegner).length === 0 ? 'nicht gedeckt' : 'nicht genug gedeckt'}.`,
    })
  }
  // Ein Feld, auf dem du in der Lösung landest, hat die gezogene Figur vorher noch bewacht.
  const verlassen = l.eigene.find((z) => z.to !== fehler.from && z.to !== fehler.to && davor.attackers(z.to, l.gegner).includes(fehler.from) && !l.vor.attackers(z.to, l.gegner).includes(fehler.to))
  if (verlassen) {
    funde.push({
      art: 'fehlzug', gewicht: 8.5, felder: [verlassen.to],
      text: `Vorher hat ${mit(fehler.piece, fehler.from)} das Feld ${verlassen.to} bewacht. Mit ${san} hat der Gegner diese Aufgabe aufgegeben.`,
    })
  }
  // Der Zug hat eine Linie geöffnet: Eine deiner Figuren zieht durch das verlassene Feld.
  const durch = l.eigene.find((z) => 'brq'.includes(z.piece) && zwischen(z.from, z.to).includes(fehler.from))
  if (durch) {
    funde.push({
      art: 'fehlzug', gewicht: 8, felder: [fehler.from],
      text: `Mit ${san} hat der Gegner das Feld ${fehler.from} geräumt und ${DER[durch.piece] === DER.q ? 'deiner Dame' : `deinem ${NAME[durch.piece]}`} den Weg nach ${durch.to} geöffnet.`,
    })
  }
  return funde
}

/** Felder zwischen zwei Feldern auf einer Linie, Reihe oder Diagonale. Leer, wenn sie nicht auf einer Bahn liegen. */
export function zwischen(a: Square, b: Square): Square[] {
  const [dl, dr] = [linieVon(b) - linieVon(a), reiheVon(b) - reiheVon(a)]
  const n = Math.max(Math.abs(dl), Math.abs(dr))
  if (n < 2 || (dl !== 0 && dr !== 0 && Math.abs(dl) !== Math.abs(dr))) return []
  return Array.from({ length: n - 1 }, (_, i) => feldAus(linieVon(a) + ((i + 1) * dl) / n, reiheVon(a) + ((i + 1) * dr) / n)!)
}

const bahn = (a: Square, b: Square) => (a[0] === b[0] ? `der ${a[0]}-Linie` : a[1] === b[1] ? `der ${a[1]}. Reihe` : 'einer Diagonale')

/** Welche Beute hatte keine Deckung? */
function ungedeckt(l: Lage): Fund[] {
  // Schlägt eine viel billigere Figur, hätte auch eine Deckung nicht geholfen.
  const lose = beuteStuecke(l).filter((b) => b.typ !== 'p' && b.amPlatz && b.feld !== l.fehler.to && WERT[b.typ] - WERT[b.durch] < 4 && l.vor.attackers(b.feld, l.gegner).length === 0)
  if (lose.length === 0) return []
  return [{
    art: 'ungedeckt', gewicht: 7 + WERT[lose[0].typ] * 0.1, felder: lose.map((b) => b.feld),
    text: lose.length === 1 ? `${gross(mit(lose[0].typ, lose[0].feld))} stand ohne Deckung.` : `${gross(liste(lose.map((b) => mit(b.typ, b.feld))))} standen ohne Deckung.`,
  }]
}

/** Ein Verteidiger, an dem allein mehrere Dinge hingen. */
function ueberlastet(l: Lage): Fund[] {
  const ziele = new Map<Square, Square[]>()
  const wichtig = l.vor.board().flat().filter((f) => f && f.color === l.gegner && f.type !== 'k' && l.vor.attackers(f.square, l.ich).length > 0)
  for (const f of wichtig) {
    const decker = l.vor.attackers(f!.square, l.gegner)
    if (decker.length === 1 && steht(l, decker[0])?.type !== 'k') ziele.set(decker[0], [...(ziele.get(decker[0]) ?? []), f!.square])
  }
  const beteiligt = new Set<Square>([...l.loesung.map((z) => z.to), ...l.loesung.filter((z) => z.color === l.gegner).map((z) => z.from)])
  const funde: Fund[] = []
  for (const [decker, felder] of ziele) {
    if (felder.length < 2 || felder.filter((f) => beteiligt.has(f)).length === 0 || !beteiligt.has(decker)) continue
    const typ = steht(l, decker)!.type
    funde.push({
      art: 'verteidiger', gewicht: 8.2, felder: [decker, ...felder],
      text: `${gross(mit(typ, decker))} musste allein ${liste(felder.map((f) => `${DEN[steht(l, f)!.type]} auf ${f}`))} decken. Beides zugleich ging nicht.`,
    })
  }
  // Der einzige Verteidiger eines späteren Ziels wird geschlagen oder weggelockt.
  for (const [i, z] of l.eigene.entries()) {
    const wer = i === 0 && z.captured && z.captured !== 'p' ? z.to : null
    const spaeter = wer && l.eigene.slice(1).find((x) => x.to !== wer && l.vor.attackers(x.to, l.gegner).includes(wer) && (x.captured || x.san.endsWith('#')))
    if (!wer || !spaeter) continue
    if (l.vor.attackers(spaeter.to, l.gegner).length > 1) continue
    funde.push({
      art: 'verteidiger', gewicht: 8.3, felder: [wer, spaeter.to],
      text: `Nur ${mit(z.captured!, wer)} bewachte das Feld ${spaeter.to}. Ohne ${z.captured === 'q' ? 'sie' : 'ihn'} steht es dir offen.`,
    })
  }
  return funde
}

/** König und eine Beute auf einer Bahn, die eine deiner Figuren in der Lösung nutzt: Spieß oder Fesselung. */
function aufEinerBahn(l: Lage): Fund[] {
  const funde: Fund[] = []
  for (const { feld, typ } of beuteStuecke(l).filter((b) => b.typ !== 'p' && b.amPlatz)) {
    const nebenan = Math.max(Math.abs(linieVon(l.koenig) - linieVon(feld)), Math.abs(reiheVon(l.koenig) - reiheVon(feld))) === 1
    const dazwischen = zwischen(l.koenig, feld)
    if (!nebenan && (dazwischen.length === 0 || dazwischen.some((x) => steht(l, x)?.color === l.gegner))) continue
    const quer = l.koenig[0] !== feld[0] && l.koenig[1] !== feld[1]
    if (!l.eigene.some((z) => z.piece !== 'n' && z.piece !== 'p' && z.piece !== 'k' && z.piece !== (quer ? 'r' : 'b') && aufBahn(z.to, l.koenig, feld))) continue
    funde.push({
      art: 'bahn', gewicht: 7.6 + WERT[typ] * 0.1, felder: [l.koenig, feld],
      text: `Der König und ${mit(typ, feld)} standen auf ${bahn(l.koenig, feld)}. Dort trifft eine einzige Figur beide.`,
    })
  }
  return funde.slice(0, 1)
}

/** Eine gefesselte Figur bewacht ihre Felder nur zum Schein. */
function gefesselt(l: Lage): Fund[] {
  const linienfiguren = l.vor.board().flat().filter((f) => f && f.color === l.ich && 'brq'.includes(f.type)).map((f) => f!)
  for (const f of linienfiguren) {
    const quer = l.koenig[0] !== f.square[0] && l.koenig[1] !== f.square[1]
    if (f.type === (quer ? 'r' : 'b')) continue
    const besetzt = zwischen(l.koenig, f.square).filter((x) => steht(l, x))
    if (besetzt.length !== 1 || steht(l, besetzt[0])!.color !== l.gegner) continue
    const [feld] = besetzt
    const typ = steht(l, feld)!.type
    const ziel = l.eigene.find((z) => z.to !== feld && !aufBahn(z.to, l.koenig, f.square) && z.to !== f.square && l.vor.attackers(z.to, l.gegner).includes(feld))
    if (!ziel) continue
    return [{
      art: 'fessel', gewicht: 8.6, felder: [feld, f.square, l.koenig],
      text: `${gross(mit(typ, feld))} war an den König gefesselt. Deshalb konnte ${typ === 'q' ? 'sie' : 'er'} auf ${ziel.to} nicht schlagen.`,
    }]
  }
  return []
}

/** Liegt das Feld auf der Geraden durch die beiden anderen? */
function aufBahn(feld: Square, a: Square, b: Square): boolean {
  if (feld === a || feld === b) return false
  const [dl, dr] = [Math.sign(linieVon(b) - linieVon(a)), Math.sign(reiheVon(b) - reiheVon(a))]
  const [fl, fr] = [linieVon(feld) - linieVon(a), reiheVon(feld) - reiheVon(a)]
  return dl === 0 ? fl === 0 : dr === 0 ? fr === 0 : fl * dr === fr * dl
}

/** Wie eingesperrt war der König schon vor der Kombination? */
function koenigsLage(l: Lage): Fund[] {
  const p = profil(l.vor.fen())
  const g = p[l.gegner]
  const matt = l.loesung.at(-1)?.san.endsWith('#') ?? false
  // Der König spielt nur eine Rolle, wenn die Kombination mit Schach beginnt oder oft Schach gibt.
  const schach = /[+#]$/.test(l.eigene[0].san) || l.eigene.filter((z) => /[+#]$/.test(z.san)).length >= 2
  const rundum = [-1, 0, 1].flatMap((d) => [-1, 0, 1].map((r) => (d === 0 && r === 0 ? null : feldAus(linieVon(l.koenig) + d, reiheVon(l.koenig) + r)))).filter((f) => f !== null)
  const zugestellt = rundum.filter((f) => steht(l, f)?.color === l.gegner)
  const frei = rundum.filter((f) => steht(l, f)?.color !== l.gegner && l.vor.attackers(f, l.ich).length === 0)
  const vorn = rundum.filter((f) => eigeneReihe(f, l.gegner) === eigeneReihe(l.koenig, l.gegner) + 1)
  const funde: Fund[] = []
  if (matt) {
    const grundreihe = eigeneReihe(l.koenig, l.gegner) === 1 && vorn.every((f) => zugestellt.includes(f)) && ['r', 'q'].includes(l.eigene.at(-1)!.piece) && eigeneReihe(l.eigene.at(-1)!.to, l.gegner) === 1
    if (grundreihe) {
      funde.push({ art: 'koenig', gewicht: 9.2, felder: vorn, text: `Der König auf ${l.koenig} war hinter seinen eigenen Figuren auf ${liste(vorn)} eingesperrt. Auf der Grundreihe konnte er nicht ausweichen.` })
    } else if (frei.length <= 2 && zugestellt.length > 0) {
      funde.push({
        art: 'koenig', gewicht: 8.8, felder: [l.koenig, ...zugestellt],
        text: `Der König auf ${l.koenig} hatte schon vorher ${frei.length === 0 ? 'kein freies Feld mehr' : `nur ${ZAHL[frei.length]} ${frei.length === 1 ? 'freies Feld' : 'freie Felder'}`}: ${zugestellt.length === 1 ? 'Eine eigene Figur steht' : `${gross(ZAHL[zugestellt.length])} eigene Figuren stehen`} ihm im Weg${rundum.length - frei.length - zugestellt.length > 0 ? ', den Rest nehmen ihm deine' : ''}.`,
      })
    } else if (frei.length <= 1) {
      funde.push({ art: 'koenig', gewicht: 8.8, felder: [l.koenig], text: `Der König auf ${l.koenig} hatte schon vorher ${frei.length === 0 ? 'kein freies Feld mehr' : 'nur ein freies Feld'}. Alle anderen nehmen ihm deine Figuren.` })
    }
  }
  if (schach || matt) {
    const offen = g.koenigSicher ? g.offenAmKoenig : []
    if (p.phase !== 'endspiel' && eigeneReihe(l.koenig, l.gegner) >= 3) {
      funde.push({ art: 'koenig', gewicht: 7.3, felder: [l.koenig], text: `Der König war bis ${l.koenig} vorgelaufen. ${zugestellt.some((f) => steht(l, f)?.type === 'p') ? 'Dort ist er viel leichter anzugreifen als hinter seinen Bauern.' : 'Dort schützen ihn keine Bauern mehr.'}` })
    } else if (!g.koenigSicher && p.phase !== 'endspiel' && 'cdef'.includes(l.koenig[0])) {
      funde.push({ art: 'koenig', gewicht: 6.8, felder: [l.koenig], text: `Der König stand noch in der Mitte${g.darfRochieren ? ' statt hinter seinen Bauern' : ' und konnte nicht mehr rochieren'}.` })
    } else if (offen.length > 0 && p.phase !== 'endspiel') {
      funde.push({ art: 'koenig', gewicht: 6.6 + offen.length * 0.2, felder: [l.koenig], text: `Vor dem König ${offen.length === 1 ? `fehlte der Bauer auf der ${offen[0]}-Linie` : `fehlten die Bauern auf der ${liste(offen.map((x) => `${x}-`))}Linie`}.` })
    }
    if (g.angreifer.length >= 3 && p.phase !== 'endspiel') {
      funde.push({ art: 'uebermacht', gewicht: 7.1, felder: g.angreifer, text: `${gross(ZAHL[g.angreifer.length] ?? `${g.angreifer.length}`)} deiner Figuren zielten schon auf Felder am König. Ab drei Angreifern lohnt es sich, jedes Schach und jedes Opfer zu prüfen.` })
    }
  }
  return funde
}

function freibauer(l: Lage): Fund[] {
  const z = l.eigene.find((x) => x.promotion)
  const lauf = z ?? l.eigene.find((x) => x.piece === 'p' && eigeneReihe(x.to, l.ich) >= 6)
  if (!lauf) return []
  const start = [...l.eigene].reverse().reduce((f, x) => (x.piece === 'p' && x.to === f ? x.from : f), lauf.from)
  const rest = 8 - eigeneReihe(start, l.ich)
  if (steht(l, start)?.type !== 'p' || rest > 3) return []
  return [{
    art: 'bauer', gewicht: 7.4 + (z ? 0.8 : 0) - rest * 0.2, felder: [start],
    text: `Dein Bauer auf ${start} war nur noch ${rest === 1 ? 'ein Feld' : `${ZAHL[rest]} Felder`} von der Umwandlung entfernt. So weit vorn bindet er Figuren des Gegners.`,
  }]
}

/** Eine wertvolle Figur, die kaum noch sichere Felder hatte. */
function gefangen(l: Lage): Fund[] {
  const g = profil(l.vor.fen())[l.gegner]
  return beuteStuecke(l).slice(0, 1).flatMap(({ feld, typ }): Fund[] => {
    if (!'rq'.includes(typ) && !'bn'.includes(typ)) return []
    const kopie = new Chess(l.vor.fen())
    try {
      if (!kopie.setTurn(l.gegner)) return []
    } catch {
      return []
    }
    const sicher = kopie.moves({ square: feld, verbose: true }).filter((z) => !kopie.attackers(z.to, l.ich).some((a) => WERT[kopie.get(a)!.type] < WERT[typ] || kopie.attackers(z.to, l.gegner).length <= 1))
    if (sicher.length > 1 || (g.reichweite.get(feld) ?? 0) === 0) return []
    return [{
      art: 'gefangen', gewicht: 7.2, felder: [feld],
      text: `${gross(mit(typ, feld))} hatte ${sicher.length === 0 ? 'kein sicheres Feld' : 'nur ein sicheres Feld'} zum Ausweichen.`,
    }]
  })
}

/** Bis zu zwei Gründe, warum die Lösung funktioniert hat. `fehler` ist der Zug des Gegners davor. */
export function ursachen(fehler: Move, loesung: Move[], themen: Thema[]): Ursache[] {
  const eigene = loesung.filter((z) => z.color === loesung[0]?.color)
  if (eigene.length === 0) return []
  const vor = new Chess(fehler.after)
  const ich = loesung[0].color
  const gegner = andere(ich)
  const koenig = vor.board().flat().find((f) => f?.type === 'k' && f.color === gegner)!.square
  const l: Lage = { vor, ich, gegner, loesung, eigene, fehler, koenig }
  const funde = [...fehlzug(l), ...ungedeckt(l), ...ueberlastet(l), ...aufEinerBahn(l), ...gefesselt(l), ...koenigsLage(l), ...freibauer(l), ...(themen.includes('trappedPiece') ? gefangen(l) : [])]
  const arten = new Set<string>()
  return funde.sort((a, b) => b.gewicht - a.gewicht).filter((f) => !arten.has(f.art) && arten.add(f.art)).slice(0, 2).map(({ text, felder }) => ({ text, felder }))
}

/** Woran man das Motiv beim nächsten Mal erkennt. */
export const SIGNAL: Record<Thema, string> = {
  mix: 'Prüf vor jedem Zug alle Schachs, Schlagzüge und Drohungen.',
  matt: 'Zähl die Felder, die dem König bleiben, und prüf dann jedes Schach.',
  angriff: 'Such ein Zielfeld am König, das nur er selbst deckt. Hol dann mit einer Drohung die Figur dazu, die dir dort noch fehlt.',
  eigen: 'Prüf nach jedem Zug des Gegners, was er damit ungedeckt oder offen gelassen hat.',
  opening: 'Hängt in der Eröffnung eine Figur oder steht der König noch in der Mitte, such nach Taktik.',
  middlegame: 'Such nach ungedeckten Figuren und einem offenen König. Dort steckt fast immer etwas.',
  endgame: 'Rechne im Endspiel jeden Bauernlauf bis zum Ende durch.',
  fork: 'Stehen zwei Figuren des Gegners ungedeckt oder König und Dame nah beieinander, such ein Feld, von dem du beide triffst.',
  pin: 'Stehen zwei Figuren des Gegners hintereinander, stell einen Läufer, Turm oder die Dame auf dieselbe Linie.',
  skewer: 'Steht der König vor einer anderen Figur auf einer Linie, gib dort Schach.',
  discoveredAttack: 'Steht eine deiner Figuren zwischen deiner Linienfigur und einem Ziel, prüf jeden Zug, mit dem sie droht.',
  discoveredCheck: 'Steht deine eigene Figur zwischen deiner Linienfigur und dem König, such ihren stärksten Zug. Das Schach kommt von allein dazu.',
  doubleCheck: 'Zielt eine Linienfigur hinter deiner eigenen auf den König, prüf Abzüge, die selbst Schach geben.',
  hangingPiece: 'Schau nach jedem Zug des Gegners: Was hat er damit ungedeckt gelassen?',
  trappedPiece: 'Hat eine Figur des Gegners kaum noch Felder, nimm ihr zuerst die letzten und greif sie dann an.',
  deflection: 'Deckt eine einzige Figur etwas Wichtiges, zwing sie weg: mit einem Schach, einem Opfer oder einer Drohung.',
  attraction: 'Fehlt dir nur, dass eine Figur auf einem schlechten Feld steht, zwing sie mit einem Opfer dorthin.',
  capturingDefender: 'Frag dich: Welche Figur hält alles zusammen? Oft lohnt es sich, genau sie zu schlagen.',
  sacrifice: 'Steht der König offen und du hast mehr Angreifer als er Verteidiger, rechne auch Opfer durch.',
  quietMove: 'Führt kein Schach und kein Schlagen zum Ziel, such den Zug, der die Fluchtwege nimmt.',
  intermezzo: 'Bevor du zurückschlägst: Gibt es ein Schach oder eine größere Drohung, die zuerst geht?',
  defensiveMove: 'Frag dich zuerst, was der Gegner droht. Such dann den Zug, der es verhindert und selbst etwas tut.',
  xRayAttack: 'Stehen Figuren auf einer Linie hintereinander, rechne weiter: Was trifft oder deckt deine Figur, wenn die vordere weg ist?',
  interference: 'Deckt eine Linienfigur etwas aus der Ferne, such ein Feld dazwischen, auf das du mit einer Drohung ziehen kannst.',
  clearance: 'Steht dir eine eigene Figur im Weg, zieh sie mit Schach oder mit einer Drohung weg.',
  zugzwang: 'Hat der Gegner kaum noch Züge, such einen Wartezug, der alles deckt. Dann muss er selbst nachgeben.',
  attackingF2F7: 'Zielen zwei deiner Figuren auf f7 oder f2, prüf das Schlagen dort. Oft steht der König danach offen.',
  kingsideAttack: 'Zähl am Königsflügel deine Angreifer und seine Verteidiger. Hast du mehr, rechne Schachs und Opfer durch.',
  exposedKing: 'Fehlen dem König die Bauern davor, prüf zuerst jedes Schach.',
  mateIn1: 'Prüf jedes Schach. Welche Fluchtfelder bleiben dem König?',
  mateIn2: 'Zähl die Fluchtfelder des Königs. Das erste Schach muss ihm die letzten nehmen.',
  mateIn3: 'Beginn mit den Schachs, auf die der Gegner nur eine Antwort hat.',
  mateIn4: 'Rechne zuerst die Züge, auf die der Gegner nur eine einzige Antwort hat.',
  mateIn5: 'Bleib bei Zügen, auf die der Gegner nur eine Antwort hat. So bleibt auch eine lange Rechnung übersichtlich.',
  backRankMate: 'Stehen vor dem König drei eigene Bauern und bewacht niemand die Grundreihe, such ein Turm- oder Damenschach dort.',
  smotheredMate: 'Ist der König von eigenen Figuren umstellt, such ein Springerschach.',
  operaMate: 'Deckt dein Läufer ein Feld neben dem König, bring dort den Turm hin.',
  pillsburysMate: 'Steht die Linie vor dem König offen und bewacht dein Läufer die Ecke, such das Turmschach.',
  anastasiaMate: 'Nimmt dein Springer dem König am Rand die Felder, such ein Schach auf der Randlinie. Oft geht ein Opfer voraus.',
  arabianMate: 'Steht der König in der Ecke und dein Springer in der Nähe, such das Turmschach direkt neben ihm.',
  epauletteMate: 'Stehen links und rechts vom König eigene Figuren, such ein Schach von vorn.',
  bodenMate: 'Schneiden sich deine Läuferdiagonalen beim König, nimm den letzten Schutz weg, notfalls mit einem Opfer.',
  hookMate: 'Steht dein Springer gedeckt neben dem König, such ein Turmschach, das er deckt.',
  cornerMate: 'Sitzt der König in der Ecke fest, weil dein Turm oder deine Dame die Linie daneben hält, such ein Springerschach.',
  triangleMate: 'Steht dein Turm direkt neben dem König, such das Damenschach auf der anderen Seite.',
  swallowstailMate: 'Stehen schräg hinter dem König eigene Figuren, such ein gedecktes Damenschach direkt vor ihm.',
  dovetailMate: 'Stehen neben dem König eigene Figuren, such ein gedecktes Damenschach schräg neben ihm.',
  morphysMate: 'Nimmt dein Turm dem König die Fluchtfelder, such ein Läuferschach.',
  blindSwineMate: 'Stehen deine Türme auf der vorletzten Reihe, such das Turmschach, das der andere deckt.',
  killBoxMate: 'Kann dein Turm direkt neben den König, und die Dame deckt ihn dort, prüf dieses Schach zuerst.',
  doubleBishopMate: 'Zielen deine Läufer auf zwei Diagonalen nebeneinander, such ein Läuferschach.',
  vukovicMate: 'Nimmt dein Springer dem König am Rand die Fluchtfelder, such ein gedecktes Turmschach direkt neben ihm.',
  balestraMate: 'Nimmt deine Dame dem König die Fluchtfelder, such ein Läuferschach.',
  promotion: 'Steht dein Bauer kurz vor dem Ziel, prüf zuerst, ob er durchläuft oder eine Figur ablenkt.',
  advancedPawn: 'Ein Bauer auf der sechsten oder siebten Reihe ist eine Figur wert. Prüf jeden Zug, der ihm den Weg frei macht.',
  enPassant: 'Zieht ein Bauer zwei Felder neben deinen, prüf das Schlagen im Vorbeigehen.',
  pawnEndgame: 'Zähl die Züge bis zur Umwandlung, deine und die des Gegners. Prüf dann, ob dein König näher herankommt.',
  rookEndgame: 'Stell den Turm hinter den Freibauern, und sperr den gegnerischen König ab.',
  queenEndgame: 'Rechne jedes Schach durch, und achte darauf, dass der Gegner nicht patt steht.',
  bishopEndgame: 'Stell deine Bauern auf Felder, die der gegnerische Läufer nicht angreifen kann.',
  knightEndgame: 'Prüf vor jedem Zug die Gabelfelder: Wohin kommt ein Springer mit Schach?',
}
