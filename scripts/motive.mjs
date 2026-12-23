// Erkennt an der Zugfolge einer Aufgabe, welches Motiv sie zeigt, und schätzt, wie schwer sie ist.
// Lieber kein Motiv als ein falsches: `node scripts/motive.mjs` vergleicht die Regeln mit den Aufgaben
// von Lichess, deren Motive und Wertungen bekannt sind.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { Chess } from 'chess.js'

const WERT = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 99 }
const andere = (f) => (f === 'w' ? 'b' : 'w')
const linie = (f) => f.charCodeAt(0) - 97
const reihe = (f) => Number(f[1])
/** Reihe aus Sicht der Farbe: 1 ist die eigene Grundreihe. */
const eigen = (f, farbe) => (farbe === 'w' ? reihe(f) : 9 - reihe(f))
const feld = (l, r) => (l >= 0 && l < 8 && r >= 1 && r <= 8 ? String.fromCharCode(97 + l) + r : null)

/** Felder zwischen zwei Feldern einer Bahn, leer bei Nachbarn, null, wenn sie auf keiner Bahn liegen. */
function dazwischen(a, b) {
  const [dl, dr] = [linie(b) - linie(a), reihe(b) - reihe(a)]
  const n = Math.max(Math.abs(dl), Math.abs(dr))
  if (n === 0 || (dl !== 0 && dr !== 0 && Math.abs(dl) !== Math.abs(dr))) return null
  return Array.from({ length: n - 1 }, (_, i) => feld(linie(a) + ((i + 1) * dl) / n, reihe(a) + ((i + 1) * dr) / n))
}
const passt = (art, a, b) => art === 'q' || (art === 'r' && (a[0] === b[0] || a[1] === b[1])) || (art === 'b' && a[0] !== b[0] && a[1] !== b[1])

const figuren = (spiel, farbe) => spiel.board().flat().filter((f) => f && f.color === farbe)
const koenig = (spiel, farbe) => figuren(spiel, farbe).find((f) => f.type === 'k').square
const material = (spiel, farbe) => figuren(spiel, farbe).reduce((s, f) => s + (f.type === 'k' ? 0 : WERT[f.type]), 0)
const nachbarn = (f) => [-1, 0, 1].flatMap((l) => [-1, 0, 1].map((r) => (l || r ? feld(linie(f) + l, reihe(f) + r) : null))).filter(Boolean)

/** Spielt die Züge und liefert Stellungen und Züge. Der erste Zug gehört dem Gegner. */
function ablauf(fen, uci) {
  const spiel = new Chess(fen)
  return uci.map((u) => {
    const zug = spiel.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] })
    return { zug, vor: new Chess(zug.before), nach: new Chess(zug.after) }
  })
}

/** Alle erkannten Motive einer Aufgabe, dazu Spielphase und Mattlänge. */
export function motiveVon(fen, uci, zugnummer) {
  const a = ablauf(fen, uci)
  const ich = a[0].nach.turn()
  const er = andere(ich)
  const eigene = a.filter((_, i) => i % 2 === 1)
  const antworten = a.filter((_, i) => i % 2 === 0).slice(1)
  const letzter = eigene.at(-1)
  const funde = new Set()

  // Spielphase nach der Zahl der Figuren ohne Bauern und Könige
  const start = a[0].nach
  const offiziere = [...figuren(start, 'w'), ...figuren(start, 'b')].filter((f) => f.type !== 'p' && f.type !== 'k')
  const entwickelt = offiziere.filter((f) => eigen(f.square, f.color) > 1).length
  funde.add(offiziere.length <= 6 ? 'endgame' : zugnummer <= 13 && offiziere.length >= 11 && entwickelt <= 9 ? 'opening' : 'middlegame')
  const arten = new Set(offiziere.map((f) => f.type))
  if (arten.size === 0) funde.add('pawnEndgame')
  if (arten.size === 1) funde.add({ r: 'rookEndgame', q: 'queenEndgame', b: 'bishopEndgame', n: 'knightEndgame' }[[...arten][0]])

  if (letzter.nach.isCheckmate()) {
    if (eigene.length <= 4) funde.add(`mateIn${eigene.length}`)
    const k = koenig(letzter.nach, er)
    const steht = (f) => letzter.nach.get(f)?.color === er
    const { piece, to } = letzter.zug
    const vorn = nachbarn(k).filter((f) => eigen(f, er) === 2)
    if (eigen(k, er) === 1 && 'rq'.includes(letzter.zug.promotion ?? piece) && to[1] === k[1] && vorn.every((f) => steht(f) && letzter.nach.attackers(f, ich).length === 0)) funde.add('backRankMate')
    if (piece === 'n' && nachbarn(k).every(steht)) funde.add('smotheredMate')
  }

  const m0 = material(start, ich) - material(start, er)
  eigene.forEach(({ zug, vor, nach }, i) => {
    const antwort = antworten[i]
    const folge = eigene[i + 1]
    const k = koenig(nach, er)
    const angreifer = nach.attackers(k, ich)
    if (angreifer.length >= 2) funde.add('doubleCheck')
    if (zug.promotion) funde.add('promotion')
    if (zug.piece === 'p' && eigen(zug.to, ich) >= 7) funde.add('advancedPawn')
    if (zug.flags.includes('e')) funde.add('enPassant')
    // Abzugsschach: Es droht nicht die gezogene Figur.
    if (angreifer.some((f) => f !== zug.to) && !zug.san.startsWith('O-O')) funde.add('discoveredCheck')
    if (!antwort || !folge) return

    // Abzugsangriff: Die nächste eigene Figur schlägt durch das eben geräumte Feld.
    if (folge.zug.captured && folge.zug.from !== zug.to && folge.zug.to !== zug.to && antwort.zug.to !== folge.zug.to && !zug.san.startsWith('O-O') && (dazwischen(folge.zug.from, folge.zug.to) ?? []).includes(zug.from) && passt(folge.zug.piece, folge.zug.from, folge.zug.to)) funde.add('discoveredAttack')

    // Gabel: Die gezogene Figur greift zwei lohnende Ziele an und holt sich danach eins davon.
    if (zug.piece !== 'k' && folge.zug.from === zug.to && folge.zug.captured) {
      const art = zug.promotion ?? zug.piece
      const ziele = figuren(nach, er).filter((f) => f.type !== 'p' && nach.attackers(f.square, ich).includes(zug.to) && (WERT[f.type] > WERT[art] || nach.attackers(f.square, er).length === 0))
      if (ziele.length >= 2 && (ziele.some((f) => f.square === folge.zug.to) || antwort.zug.to === folge.zug.to)) funde.add('fork')
    }

    // Spieß: Die wertvollere Figur vorn weicht aus, dahinter fällt die andere.
    if (folge.zug.from === zug.to && folge.zug.captured && 'brq'.includes(zug.promotion ?? zug.piece)) {
      const weg = dazwischen(folge.zug.from, folge.zug.to)
      if (weg?.includes(antwort.zug.from) && !antwort.zug.captured && WERT[antwort.zug.piece] > WERT[folge.zug.captured] && !weg.includes(antwort.zug.to)) funde.add('skewer')
    }

    // Verteidiger beseitigen: Nur die geschlagene Figur hat das nächste Ziel gedeckt.
    if (zug.captured && zug.captured !== 'p' && folge.zug.captured && folge.zug.to !== zug.to && antwort.zug.to !== folge.zug.to) {
      const decker = vor.attackers(folge.zug.to, er)
      if (decker.length === 1 && decker[0] === zug.to && vor.get(folge.zug.to)?.color === er) funde.add('capturingDefender')
    }

    // Hinlenkung: Der Gegner schlägt auf dem angebotenen Feld, und genau dort trifft ihn der nächste Zug.
    if (antwort.zug.captured && antwort.zug.to === zug.to && 'kqr'.includes(antwort.zug.piece)) {
      const trifft = folge.nach.attackers(zug.to, ich).includes(folge.zug.to)
      if (trifft && (antwort.zug.piece === 'k' || eigene[i + 2]?.zug.to === zug.to)) funde.add('attraction')
    }

    // Ablenkung: Der einzige Bewacher des nächsten Zielfelds schlägt und steht danach falsch.
    if (folge.zug.to !== antwort.zug.to && antwort.zug.piece !== 'k' && antwort.zug.captured && antwort.zug.to === zug.to) {
      const vorher = nach.attackers(folge.zug.to, er)
      const nachher = antwort.nach.attackers(folge.zug.to, er)
      if (vorher.includes(antwort.zug.from) && !nachher.includes(antwort.zug.to) && nachher.length === 0 && ((folge.zug.captured ?? 'p') !== 'p' || folge.zug.promotion || folge.nach.isCheckmate())) funde.add('deflection')
    }

    // Stiller Zug: kein Schach, kein Schlagen und auch keine sichtbare Drohung.
    if (!zug.captured && !zug.san.includes('+') && !zug.promotion && !vor.isCheck() && zug.piece !== 'k' && !(zug.piece === 'p' && eigen(zug.to, ich) >= 6)) {
      const droht = figuren(nach, er).some((f) => nach.attackers(f.square, ich).includes(zug.to) && (WERT[f.type] > WERT[zug.piece] || nach.attackers(f.square, er).length === 0))
      if (!droht) funde.add('quietMove')
    }

    // Zwischenzug: Erst eine andere Drohung, dann wird doch noch zurückgeschlagen.
    const davor = i === 0 ? a[0] : antworten[i - 1]
    if (davor.zug.captured && zug.to !== davor.zug.to && folge.zug.to === davor.zug.to && folge.zug.captured && antwort.zug.to !== davor.zug.to && vor.attackers(davor.zug.to, ich).length > 0) funde.add('intermezzo')
  })

  // Fesselung an den König: Die gefesselte Figur fällt, oder sie darf nicht schlagen.
  for (const [i, { zug, vor }] of eigene.entries()) {
    const k = koenig(vor, er)
    for (const f of figuren(vor, ich).filter((x) => 'brq'.includes(x.type) && passt(x.type, x.square, k))) {
      const besetzt = (dazwischen(f.square, k) ?? []).filter((x) => vor.get(x))
      if (besetzt.length !== 1 || vor.get(besetzt[0]).color !== er) continue
      const [p] = besetzt
      const art = vor.get(p).type
      // Eine Figur, die sich gerade erst dazwischengestellt hat, zählt nicht.
      if (i > 0 && zug.to === p && art !== 'p' && antworten[i - 1].zug.to !== p) funde.add('pin')
      // Der Zug betritt ein Feld, das nur die gefesselte Figur bewacht.
      if (zug.to !== p && !(dazwischen(f.square, k) ?? []).includes(zug.to) && zug.to !== f.square) {
        const wache = vor.attackers(zug.to, er)
        if (wache.length === 1 && wache[0] === p) funde.add('pin')
      }
    }
  }

  // Hängende Figur: Der erste Zug holt eine ungedeckte Figur, ohne dass es ein Rücktausch ist.
  const erster = eigene[0].zug
  if (erster.captured && erster.captured !== 'p') {
    const frei = eigene[0].vor.attackers(erster.to, er).length === 0
    const tausch = a[0].zug.to === erster.to && a[0].zug.captured && WERT[a[0].zug.captured] >= WERT[erster.captured]
    if (frei && !tausch) funde.add('hangingPiece')
  }

  // Opfer: Auch nach dem nächsten eigenen Zug fehlt noch Material. Ein kurzer Umweg beim Tauschen zählt nicht.
  if (eigene.slice(1).some(({ nach }) => material(nach, ich) - material(nach, er) <= m0 - 2) && !a.some(({ zug }) => zug.promotion && zug.color === er)) funde.add('sacrifice')

  return [...funde]
}

const THEMEN = ['fork', 'pin', 'skewer', 'discoveredAttack', 'discoveredCheck', 'doubleCheck', 'hangingPiece', 'deflection', 'attraction', 'capturingDefender', 'sacrifice', 'quietMove', 'intermezzo', 'backRankMate', 'smotheredMate', 'promotion', 'advancedPawn', 'enPassant', 'opening', 'endgame']

/** Diese Motive stimmen im Vergleich mit Lichess fast immer. Die übrigen helfen nur beim Schätzen der Schwierigkeit. */
export const SICHER = new Set([
  'fork', 'skewer', 'discoveredAttack', 'discoveredCheck', 'doubleCheck', 'hangingPiece', 'attraction', 'sacrifice', 'backRankMate', 'smotheredMate',
  'mateIn1', 'mateIn2', 'mateIn3', 'mateIn4', 'promotion', 'advancedPawn', 'enPassant', 'opening', 'middlegame', 'endgame',
  'pawnEndgame', 'rookEndgame', 'queenEndgame', 'bishopEndgame', 'knightEndgame',
])

/** Was eine Aufgabe leicht oder schwer macht, als Zahlen. */
function merkmale(fen, uci, themen) {
  const a = ablauf(fen, uci)
  const eigene = a.filter((_, i) => i % 2 === 1)
  const n = eigene.length
  const [e] = eigene
  const matt = eigene.at(-1).nach.isCheckmate()
  const ich = e.zug.color
  const moeglich = a[0].nach.moves()
  const wahl = moeglich.length
  // Verlockende andere Züge und wie offensichtlich der richtige ist
  const schachs = moeglich.filter((z) => /[+#]/.test(z)).length
  const schlaege = moeglich.filter((z) => z.includes('x')).length
  const angeboten = e.nach.attackers(e.zug.to, andere(ich)).length > 0
  const billiger = angeboten && e.nach.attackers(e.zug.to, andere(ich)).some((f) => WERT[e.nach.get(f).type] < WERT[e.zug.promotion ?? e.zug.piece])
  const bedroht = figuren(a[0].nach, ich).filter((f) => f.type !== 'p' && f.type !== 'k' && a[0].nach.attackers(f.square, andere(ich)).length > 0 && a[0].nach.attackers(f.square, ich).length === 0).length
  const still = eigene.filter(({ zug }) => !zug.captured && !zug.san.includes('+') && !zug.san.includes('#')).length
  const alle = figuren(a[0].nach, 'w').length + figuren(a[0].nach, 'b').length
  const gewinn = e.zug.captured ? WERT[e.zug.captured] - (e.vor.attackers(e.zug.to, andere(ich)).length > 0 ? WERT[e.zug.piece] : 0) : 0
  const zurueck = eigen(e.zug.to, ich) < eigen(e.zug.from, ich)
  const nehmen = a[0].zug.to === e.zug.to
  return [
    1, Math.min(n, 5), n === 1, n === 2, n >= 4, matt, matt && n === 1, matt && n === 2, matt && n === 3,
    Boolean(e.zug.captured), /[+#]/.test(e.zug.san), !e.zug.captured && !/[+#]/.test(e.zug.san), gewinn / 9, gewinn > 0, gewinn < 0,
    schachs / 5, schlaege / 5, /[+#]/.test(e.zug.san) ? Math.log(schachs + 1) : 0, e.zug.captured ? Math.log(schlaege + 1) : 0, angeboten, billiger, bedroht,
    Math.log(wahl + 1), still, alle / 32, zurueck, nehmen, a[0].nach.isCheck(),
    e.zug.piece === 'q', e.zug.piece === 'n', e.zug.piece === 'p', e.zug.piece === 'k', e.zug.piece === 'r',
    eigene.filter(({ zug }) => /[+#]/.test(zug.san)).length / n, matt && !/[+#]/.test(e.zug.san),
    ...THEMEN.map((t) => themen.includes(t)),
  ].map(Number)
}

/** Ausgleichsgerade über alle Merkmale, gelernt an Aufgaben mit bekannter Wertung. */
export function lerneWertung(aufgaben) {
  const X = aufgaben.map((r) => merkmale(r[1], r[2].split(' '), r[5].split(' ')))
  const y = aufgaben.map((r) => r[3])
  const m = X[0].length
  const A = Array.from({ length: m }, (_, i) => Array.from({ length: m + 1 }, (_, j) => X.reduce((s, x, k) => s + x[i] * (j === m ? y[k] : x[j]), 0) + (i === j ? 2 : 0)))
  for (let i = 0; i < m; i++) {
    let p = i
    for (let k = i + 1; k < m; k++) if (Math.abs(A[k][i]) > Math.abs(A[p][i])) p = k
    ;[A[i], A[p]] = [A[p], A[i]]
    for (let k = 0; k < m; k++) {
      if (k === i) continue
      const f = A[k][i] / A[i][i]
      for (let j = i; j <= m; j++) A[k][j] -= f * A[i][j]
    }
  }
  const w = A.map((z, i) => z[m] / z[i])
  return (fen, uci, themen) => merkmale(fen, uci, themen).reduce((s, x, i) => s + x * w[i], 0)
}

export const zugnummer = (fen) => Number(fen.split(' ')[5])
export const lichessAufgaben = () => JSON.parse(readFileSync(resolve(import.meta.dirname, '../src/taktik/aufgaben.json'), 'utf8')).aufgaben

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const alle = lichessAufgaben()
  const probe = alle.filter((_, i) => i % 3 === 0)
  const zahl = {}
  const abweichung = []
  for (const r of probe) {
    const echt = new Set(r[5].split(' '))
    const mein = new Set(motiveVon(r[1], r[2].split(' '), zugnummer(r[1])))
    for (const t of new Set([...echt, ...mein])) {
      const z = (zahl[t] ??= { beide: 0, nurIch: 0, nurLichess: 0 })
      z[echt.has(t) && mein.has(t) ? 'beide' : mein.has(t) ? 'nurIch' : 'nurLichess']++
    }
  }
  console.table(Object.fromEntries(Object.entries(zahl).sort().map(([t, z]) => [t, { ...z, stimmt: `${Math.round((100 * z.beide) / Math.max(1, z.beide + z.nurIch))} %`, gefunden: `${Math.round((100 * z.beide) / Math.max(1, z.beide + z.nurLichess))} %` }])))
  const schaetze = lerneWertung(probe)
  for (const r of alle.filter((_, i) => i % 3 === 1)) abweichung.push(schaetze(r[1], r[2].split(' '), r[5].split(' ')) - r[3])
  const mittel = abweichung.reduce((s, x) => s + Math.abs(x), 0) / abweichung.length
  console.log(`Schwierigkeit: im Mittel ${Math.round(mittel)} Punkte daneben (${abweichung.length} Aufgaben, die nicht zum Lernen dienten)`)
}
