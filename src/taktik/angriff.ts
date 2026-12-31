// Woran man erkennt, dass sich ein Angriff auf den König lohnt: Wo ist er schwach, wohin kann er noch, wer zielt
// schon auf ihn, und welches Matt droht ein ruhiger Zug? Alles ist aus der Stellung gerechnet.
// Die Auswahl der Merkmale ist gemessen: `scripts/angriffe.mjs` vergleicht Stellungen vor dem Matt mit denselben
// Partien fünf Züge früher.
import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js'
import type { Pfeil } from '../brett/Brett'
import { mattMitSchach } from '../coach/matt'
import { andere, figurenAuf, koenigszone, linieVon, reiheVon } from '../coach/profil'
import { DEIN, NAME, gross, liste } from '../coach/sprache'
import { sanDeutsch } from '../game/notation'

export interface Blickpunkt {
  art: 'ziel' | 'flucht' | 'angreifer'
  name: string
  anzahl: number
  text: string
  /** So zeigt es das Brett. */
  felder: Square[]
  pfeile: Pfeil[]
}

interface Kraft {
  feld: Square
  art: PieceSymbol
  /** Das Feld am König, auf das die Figur zielt. */
  ziel: Square
}

export const abstand = (a: Square, b: Square) => Math.max(Math.abs(linieVon(a) - linieVon(b)), Math.abs(reiheVon(a) - reiheVon(b)))

/** Felder, auf die der König ziehen könnte, wenn er dürfte. Geschlagene Figuren zählen mit, die Rochade nicht. */
function fluchtfelder(fen: string, koenig: Square, er: Color): Square[] {
  const brett = new Chess(fen)
  // Ohne den König auf seinem Platz wirken Dame, Turm und Läufer durch ihn hindurch.
  brett.remove(koenig)
  return koenigszone(koenig, er).filter((f) => {
    const dort = brett.get(f)
    if (abstand(f, koenig) !== 1 || dort?.color === er) return false
    if (dort) brett.remove(f)
    const frei = brett.attackers(f, andere(er)).length === 0
    if (dort) brett.put(dort, f)
    return frei
  })
}

/** Wer von einer Farbe auf dieses Feld zielt, auch durch eigene Linienfiguren auf derselben Bahn hindurch. */
function zielenAuf(fen: string, feld: Square, farbe: Color): Square[] {
  const brett = new Chess(fen)
  const funde = new Set<Square>()
  for (;;) {
    const neu = brett.attackers(feld, farbe).filter((f) => !funde.has(f))
    neu.forEach((f) => funde.add(f))
    const linien = neu.filter((f) => 'qrb'.includes(brett.get(f)!.type))
    if (linien.length === 0) return [...funde]
    linien.forEach((f) => brett.remove(f))
  }
}

const kurz = (k: { feld: Square; art: PieceSymbol }) => `${NAME[k.art]} ${k.feld}`

interface Zonenfeld {
  feld: Square
  /** Direkt neben dem König. */
  nah: boolean
  /** Eigene Figuren, die darauf zielen, auch hintereinander. */
  meine: Square[]
}

export interface Koenigslage {
  koenig: Square
  /** Alle Felder am König, mit einer Reihe Vorsprung in deine Richtung. */
  am: Zonenfeld[]
  /** Die Zielfelder: Nur der König deckt sie, und du zielst schon darauf. */
  ziele: Zonenfeld[]
  flucht: Square[]
}

/** Die gemessenen Merkmale eines Angriffs als Felder. `ich` greift an. */
export function koenigslage(fen: string, ich: Color): Koenigslage {
  const spiel = new Chess(fen)
  const er = andere(ich)
  const koenig = spiel.findPiece({ type: 'k', color: er })[0]
  const am = koenigszone(koenig, er).filter((f) => f !== koenig).map((feld) => ({ feld, nah: abstand(feld, koenig) === 1, meine: zielenAuf(fen, feld, ich) }))
  const nurKoenig = (f: Square) => spiel.attackers(f, er).every((a) => a === koenig)
  return { koenig, am, ziele: am.filter((f) => f.nah && spiel.get(f.feld)?.color !== ich && f.meine.length > 0 && nurKoenig(f.feld)), flucht: fluchtfelder(fen, koenig, er) }
}

/** Was man vor einem Angriff prüft: Wo könnte das Matt kommen, wohin kann der König, und wer hilft mit? `ich` greift an. */
export function blickAufKoenig(fen: string, ich: Color): Blickpunkt[] {
  const spiel = new Chess(fen)
  const figuren = figurenAuf(spiel)
  const { koenig, am, ziele, flucht } = koenigslage(fen, ich)
  // Jede Figur zeigt auf das Feld, um das es geht: zuerst ein Zielfeld, sonst das Feld, auf das die meisten zielen.
  const wert = (f: (typeof am)[number]) => (ziele.includes(f) ? 20 : 0) + (f.nah ? 10 : 0) + f.meine.length
  const felder = [...am].sort((a, b) => wert(b) - wert(a))
  const [angreifer, fehlen]: [Kraft[], Kraft[]] = [[], []]
  for (const { feld, art } of figuren.filter((f) => f.farbe === ich && f.art !== 'p' && f.art !== 'k').sort((a, b) => 'qrbn'.indexOf(a.art) - 'qrbn'.indexOf(b.art))) {
    const ziel = felder.find((f) => f.meine.includes(feld))?.feld
    if (ziel) angreifer.push({ feld, art, ziel })
    else fehlen.push({ feld, art, ziel: feld })
  }
  const pfeil = (von: Square, nach: Square): Pfeil => ({ von, nach, farbe: 'weg' })
  const zielende = [...new Set(ziele.flatMap((f) => f.meine))]
  return [
    {
      art: 'ziel', name: ziele.length === 1 ? 'Zielfeld' : 'Zielfelder', anzahl: ziele.length, felder: ziele.map((f) => f.feld),
      pfeile: ziele.flatMap((f) => f.meine.map((von) => pfeil(von, f.feld))),
      text: ziele.length === 0 ? 'Noch zielst du auf kein Feld am König, das nur er selbst deckt.'
        : `Nur der König deckt ${liste(ziele.map((f) => f.feld))}. ${zielende.length === 1 ? `${gross(DEIN[spiel.get(zielende[0])!.type])} zielt` : 'Du zielst'} schon darauf.`,
    },
    {
      art: 'flucht', name: flucht.length === 1 ? 'Fluchtfeld' : 'Fluchtfelder', anzahl: flucht.length, felder: flucht.length > 0 ? flucht : [koenig], pfeile: [],
      text: flucht.length === 0 ? 'Der König kann nirgends hin.' : `Der König kann ${flucht.length === 1 ? 'nur ' : ''}nach ${liste(flucht)}.`,
    },
    {
      art: 'angreifer', name: 'Angreifer', anzahl: angreifer.length, felder: angreifer.map((a) => a.feld), pfeile: angreifer.map((a) => pfeil(a.feld, a.ziel)),
      text: [
        angreifer.length === 0 ? 'Noch zielt keine deiner Figuren auf Felder am König.'
          : angreifer.length === 1 ? `Nur ${DEIN[angreifer[0].art]} auf ${angreifer[0].feld} zielt auf Felder am König.`
            : `${liste(angreifer.map(kurz))} zielen auf Felder am König.`,
        fehlen.length > 0 ? `Noch nicht dabei: ${liste(fehlen.map((f) => kurz(f)))}.` : 'Alle deine Figuren sind dabei.',
      ].join(' '),
    },
  ]
}

export interface Drohung {
  zug: Move
  /** In so vielen Zügen wäre es matt. */
  in: 1 | 2
}

/** Kein Schach, kein Schlagen, keine Umwandlung. */
export const istRuhig = (z: Move) => !z.captured && !z.promotion && !/[+#]/.test(z.san)

/**
 * Das Matt, das der letzte Zug droht: Dürfte dieselbe Seite gleich noch einmal ziehen, wäre es höchstens zwei Schachs
 * entfernt. Gibt es mehrere, zählt das, mit dem die Lösung am Ende matt setzt.
 */
export function drohung(fen: string, ende?: Move): Drohung | null {
  const spiel = new Chess(fen)
  if (spiel.isGameOver() || spiel.isCheck()) return null
  spiel.setTurn(andere(spiel.turn()))
  const matts = spiel.moves({ verbose: true }).filter((z) => z.san.endsWith('#'))
  if (matts.length > 0) return { zug: matts.find((z) => z.to === ende?.to && z.piece === ende.piece) ?? matts[0], in: 1 }
  const lang = mattMitSchach(spiel.fen())
  return lang && { zug: lang.zug, in: 2 }
}

/** „Dxg2 matt“ oder „Lxh7 Schach und danach Matt“ */
export function drohungText({ zug, in: n }: Drohung): string {
  const san = sanDeutsch(zug.san).replace(/[+#]$/, '')
  return n === 1 ? `${san} matt` : `${san} Schach und danach Matt`
}
