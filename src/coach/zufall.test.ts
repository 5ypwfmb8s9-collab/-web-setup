// Zufällige Stellungen und Fortsetzungen: Der Coach darf nie abstürzen und nie etwas sagen, das nicht
// zu den Zügen passt. Ein Fehler beim Zeichnen würde sonst mitten in der Partie die Anzeige kosten.
// Mehr oder andere Stellungen prüfen: ZUFALL=1000 SAAT=7 npx vitest run src/coach/zufall.test.ts
import { Chess, type Move, type PieceSymbol, type Square } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { zugAuftrag } from '../ki/auftrag'
import { beurteile, type Zugurteil } from './einstufung'
import { kurs, ziele } from './strategie'
import { analyse } from './testhilfe'
import { analyseGegnerzug, faktenZumZug, textZumGegnerzug, textZumZug } from './texte'
import { tipps } from './tipp'
import { materialbilanz } from './material'
import { DER } from './sprache'
import { verlustDurch } from './verlust'

const ANZAHL = Number(process.env.ZUFALL ?? 60)
const SAAT = Number(process.env.SAAT ?? 2024)

/** Stellungen, aus denen heraus gewürfelt wird: Rochaden, Umwandlungen, en passant, Fesselungen, Endspiele. */
const STARTS = [
  'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  'r3k2r/pppq1ppp/2npbn2/2b1p3/2B1P3/2NPBN2/PPPQ1PPP/R3K2R w KQkq - 0 8',
  'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1',
  '4k3/8/4b3/8/8/8/P6P/R3K2R w KQ - 0 1',
  'r3k2r/p6p/8/8/8/4B3/8/4K3 b kq - 0 1',
  '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1',
  'n1n5/PPPk4/8/8/8/8/4Kppp/5N1N b - - 0 1',
  '6k1/5ppp/2n5/8/3B4/5N2/5PPP/6K1 w - - 0 1',
  'r1b1kb1r/pp1n1ppp/2p1pn2/q2p2B1/2PP4/2N1PN2/PP1Q1PPP/R3KB1R b KQkq - 3 7',
  '4r1k1/5ppp/8/8/4N3/8/4B1PP/6K1 w - - 0 1',
  'r1r3k1/pQ2ppbp/2n3p1/8/8/4P2P/PP3PP1/3R1RK1 b - - 0 18',
]

/** Immer dieselbe Folge, damit ein Fehler sich wiederholen lässt. */
function wuerfel(start: number): () => number {
  let s = start
  return () => {
    s = (s * 16807) % 2147483647
    return s / 2147483647
  }
}

/**
 * Ein erlaubter Zug. Schlagen, Schach, Rochade und Umwandlung kommen öfter dran als im Spiel.
 * Gefragt wird Figur für Figur, denn alle Züge auf einmal auszuschreiben dauert zehnmal so lange.
 */
function irgendeiner(spiel: Chess, r: () => number): Move | undefined {
  const felder = spiel.board().flat().filter((f) => f?.color === spiel.turn()).map((f) => ({ feld: f!.square, los: f!.type === 'k' ? r() * 0.6 : r() }))
  const besonders = r() < 0.6
  let sonst: Move | undefined
  for (const [i, { feld }] of felder.sort((a, b) => a.los - b.los).entries()) {
    if (sonst && (!besonders || i > 5)) break
    const zuege = spiel.moves({ square: feld, verbose: true })
    const wahl = besonders ? zuege.filter((z) => z.captured || z.promotion || z.san.includes('+') || z.san.startsWith('O')) : zuege
    if (wahl.length > 0) return wahl[Math.floor(r() * wahl.length)]
    sonst ??= zuege[Math.floor(r() * zuege.length)]
  }
  return sonst
}

/** Zugfolge wie von Stockfish, aber gewürfelt. Manchmal ist sie sehr kurz. */
function linie(fen: string, r: () => number): string[] {
  const spiel = new Chess(fen)
  const zuege: string[] = []
  for (let i = Math.floor(r() * 11); i >= 0; i--) {
    const zug = irgendeiner(spiel, r)
    if (!zug) break
    spiel.move(zug)
    zuege.push(zug.lan)
  }
  return zuege
}

type Zeile = Parameters<typeof analyse>[0]

/** Bis zu drei Varianten mit absteigender Bewertung, ab und zu mit Matt für eine der beiden Seiten. */
function gerechnet(fen: string, r: () => number) {
  const linien = [linie(fen, r), linie(fen, r), linie(fen, r)].filter((l, i, alle) => alle.findIndex((a) => a[0] === l[0]) === i)
  let wert = Math.round((r() - 0.4) * 1400)
  return analyse(...linien.map((pv, i): Zeile => {
    const matt = r()
    if (i > 0) wert -= Math.round(r() * r() * 500)
    return [i === 0 && matt < 0.08 ? `#${1 + Math.floor(r() * 4)}` : matt > 0.95 ? `#${-1 - Math.floor(r() * 4)}` : wert, ...pv]
  }))
}

interface Fall { fen: string; zug: Move; vorzug: Move | null; urteil: Zugurteil; texte: string[] }

/** Würfelt eine Partie weiter und lässt den Coach zu jedem Zug alles sagen, was er sagen kann. */
function* faelle(anzahl: number, saat: number): Generator<Fall> {
  const r = wuerfel(saat)
  let gezaehlt = 0
  for (let nr = 0; gezaehlt < anzahl; nr++) {
    const spiel = new Chess(STARTS[nr % STARTS.length])
    // history() spielt die Partie jedes Mal neu durch, eine eigene Liste ist viel schneller.
    const zuege: Move[] = []
    let davor: number | undefined
    for (let i = 0; i < 24 && gezaehlt < anzahl && !spiel.isGameOver(); i++, gezaehlt++) {
      const fen = spiel.fen()
      const vorzug = zuege.at(-1) ?? null
      const vorher = gerechnet(fen, r)
      const bester = vorher.bestzug!
      const zug = spiel.move(r() < 0.25 ? { from: bester.slice(0, 2), to: bester.slice(2, 4), promotion: bester[4] } : irgendeiner(spiel, r)!)
      zuege.push(zug)
      const urteil = beurteile({ fenVorher: fen, uci: zug.lan, vorher, nachher: spiel.isGameOver() ? null : gerechnet(spiel.fen(), r), vorzug, theorie: null, gewinnDavor: r() < 0.7 ? davor : undefined })
      if (!urteil) continue
      davor = urteil.gewinnNachher
      const texte: string[] = []
      const t = textZumZug(fen, zug.lan, urteil, { vorzug, niveau: (['einfach', 'mittel', 'stark'] as const)[i % 3] })
      expect(t.warum.length, `${fen} ${zug.lan}`).toBeLessThanOrEqual(3)
      texte.push(t.einstieg, ...t.warum, ...(t.besser ? [t.besser.text] : []), ...(t.lernhinweis ? [t.lernhinweis] : []))
      texte.push(textZumGegnerzug(fen, zug.lan, urteil, { vorzug }), textZumGegnerzug(fen, zug.lan, null, { vorzug }), faktenZumZug(fen, zug.lan, vorzug))
      texte.push(...tipps(fen, vorher, vorzug).map((t) => t.text))
      analyseGegnerzug(fen, zug.lan, urteil, vorzug)
      ziele(fen, vorher.varianten)
      const plan = kurs(fen, vorher.varianten, vorzug)
      zugAuftrag({ zuege, urteile: zuege.map((_, k) => (k === zuege.length - 1 ? urteil : null)), index: zuege.length - 1, ich: zug.color, niveau: 'mittel', kurs: plan })?.bau()
      yield { fen, zug, vorzug, urteil, texte: texte.filter((t) => t !== '') }
    }
  }
}

describe('Der Coach hält jeder Stellung stand', () => {
  it('stürzt nicht ab, schreibt ganze Sätze und behauptet nichts, was die Züge widerlegen', () => {
    for (const { fen, zug, urteil, texte } of faelle(ANZAHL, SAAT)) {
      const wo = `${fen} | ${zug.lan} | ${urteil.folge.join(' ')}`
      for (const t of texte) {
        expect(t, wo).not.toMatch(/undefined|null|NaN|\[object| {2}|\.\.| [.,]|\b0 (Bauer|Züge)/)
        expect(t, wo).toMatch(/[.!?]$/)
      }
      const antwort = urteil.folge[0]
      const alles = texte.join(' ')
      // Wer laut Coach jetzt schlägt, tut das in der Zugfolge mit dem ersten Zug.
      for (const [, von] of alles.matchAll(/(?:Jetzt schlägt (?:ihn|sie) \S+ \S+|geht verloren: \S+ \S+) auf ([a-h][1-8])/g)) expect(antwort?.slice(0, 2), wo).toBe(von)
      if (alles.includes('Dafür bekommst du nichts.')) {
        const zurueck = urteil.folge.findIndex((u, i) => i % 2 === 1 && u.slice(2, 4) === antwort.slice(2, 4))
        expect(zurueck === -1 || urteil.folge.slice(1, zurueck).some((u) => u.startsWith(antwort.slice(2, 4))), wo).toBe(true)
      }
    }
  }, 60_000)

  it('erklärt jeden Verlust so, wie er auf dem Brett geschieht', () => {
    const gesehen = new Set<string>()
    for (const start of STARTS) {
      const vorher = new Chess(start)
      const ich = vorher.turn()
      const gegner = ich === 'w' ? 'b' : 'w'
      for (const zug of vorher.moves({ verbose: true })) {
        const nachher = new Chess(zug.after)
        for (const antwort of nachher.moves({ verbose: true }).filter((z) => z.captured)) {
          const wo = `${start} | ${zug.lan} ${antwort.lan}`
          let v: ReturnType<typeof verlustDurch>
          try {
            v = verlustDurch(zug, [antwort.lan], materialbilanz(start, [], ich), false)
          } catch (fehler) {
            throw new Error(`${wo}: ${String(fehler)}`, { cause: fehler })
          }
          if (!v?.grund) continue
          gesehen.add(v.grund)
          const feld = (antwort.isEnPassant() ? `${antwort.to[0]}${antwort.from[1]}` : antwort.to) as Square
          const nenne = (f: Square, brett: Chess) => DER[brett.get(f)?.type as PieceSymbol]?.split(' ')[1]
          // Wer schlägt und was verschwindet, steht im Satz.
          expect(v.text, wo).toContain(`${nenne(antwort.from, nachher)} auf ${antwort.from}`)
          expect(v.text, wo).toContain(nenne(feld, nachher)!.replace(/n$/, ''))
          const deckte = (von: Square) => vorher.attackers(feld, ich).includes(von)
          if (v.grund === 'selbst' || v.grund === 'geschlagen') expect(antwort.to === zug.to || antwort.isEnPassant(), wo).toBe(true)
          if (v.grund === 'uebersehen') expect(vorher.attackers(feld, gegner), wo).toContain(antwort.from)
          if (v.grund === 'linie') expect(vorher.attackers(feld, gegner), wo).not.toContain(antwort.from)
          if (v.grund === 'deckung') {
            const von = /^Auf ([a-h][1-8]) hat deine? \S+/.exec(v.text)![1] as Square
            expect(deckte(von) && nachher.get(von) === undefined, wo).toBe(true)
          }
          if (v.grund === 'imweg') {
            const von = /im Weg: \S+ \S+ auf ([a-h][1-8])/.exec(v.text)![1] as Square
            expect(deckte(von) && nachher.get(von) !== undefined && !nachher.attackers(feld, ich).includes(von), wo).toBe(true)
          }
        }
      }
    }
    // Sonst prüft der Test weniger, als er verspricht.
    expect([...gesehen].sort()).toEqual(['deckung', 'direkt', 'geschlagen', 'imweg', 'linie', 'selbst', 'uebersehen'])
  }, 30_000)
})
