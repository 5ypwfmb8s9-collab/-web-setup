// Faktenprüfung für KI-Texte: Jede Aussage, die sich nachrechnen lässt, wird mit der Stellung
// und den Varianten von Stockfish verglichen. Stimmt eine nicht, erscheint der Text nicht.
import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js'

export interface Grundlage {
  /** Der Text, den Claude bekommen hat. Fachbegriffe gelten nur, wenn sie dort vorkommen. */
  daten: string
  ich: Color
  /** Alle Stellungen aus den Daten als FEN. */
  stellungen: string[]
  /** Alle Züge aus den Daten. */
  zuege: Move[]
  /** Erlaubte Zahlen für „Matt in n Zügen“. */
  matt: number[]
  /** Erlaubte Prozentwerte. */
  prozente: number[]
  /** Figuren, die in einer Variante verloren gehen oder gerade zu haben sind. Leer: Es gibt nichts zu gewinnen. */
  beute: PieceSymbol[]
}

const DEUTSCH: Record<string, string> = { N: 'S', B: 'L', R: 'T', Q: 'D' }
const TYP: Record<string, PieceSymbol> = { K: 'k', D: 'q', T: 'r', L: 'b', S: 'n' }
const ZAHLWORT = ['null', 'einem', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn']
const FIGUR = '(?:Könige?|Königs|Königen|Damen?|Turm|Turms|Türmen?|Läufern?|Läufers|Springern?|Springers|Bauern?|Bauer)'
const ANFANG = '(?<!\\p{L})'
const SCHLUSS = '(?![\\p{L}\\d])'

/** Begriffe, die eine nachprüfbare Behauptung sind. Rechts steht, woran man sie in den Daten erkennt. */
const BEGRIFFE: [RegExp, RegExp][] = [
  [/gabel|doppelangriff/i, /gabel|gleichzeitig|doppelangriff/i],
  [/fessel/i, /fessel/i],
  [/spieß/i, /spieß/i],
  [/abzug/i, /abzug|den Weg zu/i],
  [/opfer/i, /opfer|zum Schlagen hin/i],
  [/außenposten|vorposten/i, /außenposten/i],
  [/freibauer/i, /freibauer/i],
  [/doppelbauer/i, /doppelbauer/i],
  [/isoliert|isolani|(?<!\p{L})vereinzelt/iu, /isoliert|vereinzelt|kein(?:en)? (?:Bauer|Bauern|Nachbar)/i],
  [/rückständig/i, /rückständig/i],
  [/überlast/i, /überlast|allein|einzige/i],
  [/raumvorteil/i, /raum/i],
  [/grundreihe/i, /grundreihe|(?:erste|1\.|achte|8\.) Reihe/i],
  [/läuferpaar/i, /läuferpaar/i],
  [/zugzwang/i, /zugzwang/i],
  [/dauerschach/i, /dauerschach/i],
  [/(?<!\p{L})patt(?!\p{L})/iu, /(?<!\p{L})patt(?!\p{L})/iu],
]

function typZu(wort: string): PieceSymbol {
  if (/^König/.test(wort)) return 'k'
  if (/^Dame/.test(wort)) return 'q'
  if (/^T[uü]rm/.test(wort)) return 'r'
  if (/^Läufer/.test(wort)) return 'b'
  return /^Springer/.test(wort) ? 'n' : 'p'
}

const anders = (f: Color): Color => (f === 'w' ? 'b' : 'w')

/** Entfernt Auszeichnungen und überträgt englische Figurenbuchstaben (Nf3) in die Schreibweise der App (Sf3). */
export function saeubere(text: string): string {
  return text
    .replace(/[*_`]/g, '')
    .replace(/(?<!\p{L})([NBRQ])(?=[a-h]?[1-8]?x?[a-h][1-8](?![\p{L}\d]))/gu, (b) => DEUTSCH[b])
    .replace(/\s+/g, ' ')
    .trim()
}

/** Baut die Prüfung für eine Datengrundlage. Das Ergebnis nennt den ersten Fehler oder null. */
export function pruefer(g: Grundlage): (text: string) => string | null {
  // Welche Figuren stehen in irgendeiner der Stellungen auf einem Feld?
  const belegt = new Map<string, Set<string>>()
  const bretter = g.stellungen.map((fen) => fen.split(' ')[0])
  for (const brett of new Set(bretter)) {
    brett.split('/').forEach((zeile, i) => {
      let linie = 0
      for (const z of zeile) {
        if (/\d/.test(z)) linie += Number(z)
        else {
          const feld = String.fromCharCode(97 + linie) + (8 - i)
          if (!belegt.has(feld)) belegt.set(feld, new Set())
          belegt.get(feld)?.add((z === z.toLowerCase() ? 'b' : 'w') + z.toLowerCase())
          linie++
        }
      }
    })
  }
  const steht = (typ: PieceSymbol, feld: string, farbe?: Color) => {
    const dort = belegt.get(feld)
    return Boolean(dort && (farbe ? dort.has(farbe + typ) : dort.has(`w${typ}`) || dort.has(`b${typ}`)))
  }
  const zieht = (typ: PieceSymbol, feld: string, farbe?: Color) => g.zuege.some((z) => z.piece === typ && z.to === feld && (!farbe || z.color === farbe))

  function falscherZug(text: string): string | null {
    for (const [ganz, buchstabe, feld] of text.matchAll(/(?<!\p{L})([KDTLS])[a-h]?[1-8]?x?([a-h][1-8])(?![\p{L}\d])/gu)) {
      if (!zieht(TYP[buchstabe], feld) && !steht(TYP[buchstabe], feld)) return `Der Zug ${ganz} kommt in den Daten nicht vor`
    }
    for (const [ganz, linie, feld] of text.matchAll(/(?<![\p{L}\d])([a-h])x([a-h][1-8])(?![\p{L}\d])/gu)) {
      if (!g.zuege.some((z) => z.piece === 'p' && z.captured && z.from[0] === linie && z.to === feld)) return `Der Zug ${ganz} kommt in den Daten nicht vor`
    }
    for (const [ganz] of text.matchAll(/[O0]-[O0](?:-[O0])?/g)) {
      const lang = ganz.length > 3
      if (!g.zuege.some((z) => (lang ? z.isQueensideCastle() : z.isKingsideCastle()))) return `Die Rochade ${ganz} kommt in den Daten nicht vor`
    }
    return null
  }

  function falschesFeld(text: string): string | null {
    const muster = new RegExp(`${ANFANG}(?:(\\p{L}+)\\s+)?(?:(\\p{L}+)\\s+)?(${FIGUR})\\s+(?:(auf|von|nach|gegen|in)\\s+)?([a-h][1-8])(?:\\s+und\\s+(?:auf\\s+)?([a-h][1-8]))?${SCHLUSS}`, 'gu')
    for (const [ganz, wort1 = '', wort2 = '', name, wie, feld, zweites] of text.matchAll(muster)) {
      const typ = typZu(name)
      const farbe = [wort2, wort1].map((w): Color | undefined => {
        if (/^dein/i.test(w)) return g.ich
        if (/^gegnerisch|^sein/i.test(w)) return anders(g.ich)
        if (/^weiß/i.test(w)) return 'w'
        return /^schwarz/i.test(w) ? 'b' : undefined
      }).find((f) => f !== undefined)
      const felder = zweites && /^(Bauern|Türmen?)$/.test(name) ? [feld, zweites] : [feld]
      for (const f of felder) {
        if (!steht(typ, f, farbe) && !(wie === 'nach' && zieht(typ, f, farbe))) return `„${ganz.trim()}“ stimmt nicht mit der Stellung überein`
      }
    }
    for (const [ganz, feld, name] of text.matchAll(new RegExp(`${ANFANG}([a-h][1-8])-(${FIGUR})${SCHLUSS}`, 'gu'))) {
      if (!steht(typZu(name), feld)) return `„${ganz}“ stimmt nicht mit der Stellung überein`
    }
    for (const [ganz, linie] of text.matchAll(new RegExp(`${ANFANG}([a-h])-Bauern?${SCHLUSS}`, 'gu'))) {
      if (![1, 2, 3, 4, 5, 6, 7, 8].some((r) => steht('p', `${linie}${r}`))) return `Einen ${ganz} gibt es nicht`
    }
    return null
  }

  function falscheLinie(text: string): string | null {
    const bauernAuf = (linie: string, brett: string) => {
      const farben = new Set<string>()
      for (const zeile of brett.split('/')) {
        const z = zeile.replace(/\d/g, (n) => ' '.repeat(Number(n)))[linie.charCodeAt(0) - 97]
        if (z === 'P' || z === 'p') farben.add(z)
      }
      return farben.size
    }
    for (const [ganz, halb, linie] of text.matchAll(/(halb)?offene[nr]?\s+([a-h])-Linie/gi)) {
      if (!bretter.some((b) => bauernAuf(linie, b) === (halb ? 1 : 0))) return `„${ganz}“ stimmt nicht mit der Stellung überein`
    }
    return null
  }

  function falschesMatt(text: string): string | null {
    if (!/(?<!\p{L})(schach)?matt/iu.test(text)) return null
    if (g.matt.length === 0 && !/(?<!\p{L})matt/iu.test(g.daten)) return 'Von Matt steht nichts in den Daten'
    const m = /in\s+(\d+|\p{L}+)\s+Zug(?:en)?(?!\p{L})|in\s+(\d+|\p{L}+)\s+Zügen/u.exec(text)
    const wort = m?.[1] ?? m?.[2]
    if (!wort) return null
    const n = /^\d+$/.test(wort) ? Number(wort) : ZAHLWORT.indexOf(wort.toLowerCase())
    return n > 0 && !g.matt.includes(n) ? `Matt in ${n} stimmt nicht` : null
  }

  function falscherGewinn(text: string): string | null {
    const verb = '(?:gewinn(?:st|t|en)|gewonnen|verlier(?:st|t|en)|verloren|erober(?:st|t|n)|kostet|einbüß(?:t|en))'
    const sache = '(Bauern?|Springer|Läufer|Turm|Türme|Dame|Figur(?:en)?|Leichtfigur(?:en)?|Qualität|Material)'
    // Zeit, Raum oder Felder zu gewinnen ist keine Aussage über Material.
    const anderes = /Zeit|Tempo|Raum|Platz|Einfluss|Feld|Linie|Partie|Kontrolle|Chance|Stärke/i
    const treffer = [
      ...text.matchAll(new RegExp(`${ANFANG}${verb}${SCHLUSS}([^.,;:!?]{0,40}?)${ANFANG}${sache}${SCHLUSS}`, 'giu')),
    ].map((m) => ({ dazwischen: m[1], was: m[2] })).concat([
      ...text.matchAll(new RegExp(`${ANFANG}${sache}${SCHLUSS}([^.,;:!?]{0,30}?)${ANFANG}${verb}${SCHLUSS}`, 'giu')),
    ].map((m) => ({ dazwischen: m[2], was: m[1] })))
    for (const { dazwischen, was } of treffer) {
      if (anderes.test(dazwischen)) continue
      const moeglich = /^(Figur|Leichtfigur)/i.test(was) ? g.beute.some((b) => b !== 'p')
        : /^Material/i.test(was) ? g.beute.length > 0
          : /^Qualität/i.test(was) ? g.beute.includes('r')
            : g.beute.includes(typZu(was))
      if (!moeglich) return `${was} zu gewinnen oder zu verlieren steht nicht in den Daten`
    }
    return null
  }

  function falscheDeckung(text: string): string | null {
    for (const satz of text.split(/(?<=[.!?])\s+/)) {
      if (!/ungedeckt|ungeschützt|schutzlos|(?<!\p{L})häng(?:t|en|ende)/iu.test(satz)) continue
      const genannt = [...satz.matchAll(new RegExp(`(${FIGUR})\\s+(?:auf\\s+)?([a-h][1-8])`, 'gu'))]
      if (genannt.length === 0) continue
      const offen = genannt.some(([, name, feld]) => g.stellungen.some((fen) => {
        const spiel = new Chess(fen)
        const f = spiel.get(feld as Square)
        return f?.type === typZu(name) && spiel.attackers(feld as Square, f.color).length === 0
      }))
      if (!offen) return 'Die genannte Figur ist gedeckt'
    }
    return null
  }

  return (text) => {
    for (const [behauptung, beleg] of BEGRIFFE) {
      if (behauptung.test(text) && !beleg.test(g.daten)) return `„${behauptung.exec(text)?.[0]}“ steht nicht in den Daten`
    }
    for (const [ganz, zahl] of text.matchAll(/(\d+)(?:,\d+)?\s*(?:%|Prozent)/g)) {
      if (!g.prozente.includes(Number(zahl))) return `${ganz} steht nicht in den Daten`
    }
    if (/(?<!\p{L})(?:gib(?:t|st)|bietet|droht)\s+(?:\p{L}+\s+){0,2}Schach(?!\p{L})/u.test(text) && !g.zuege.some((z) => /[+#]/.test(z.san))) {
      return 'Ein Schach kommt in den Daten nicht vor'
    }
    return falscherZug(text) ?? falschesFeld(text) ?? falscheLinie(text) ?? falschesMatt(text) ?? falscherGewinn(text) ?? falscheDeckung(text)
  }
}
