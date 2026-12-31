// Warum ist ein Versuch falsch? Stockfish prüft die Stellung vor und nach dem Zug,
// daraus entsteht derselbe Coach-Text wie in der Partie – ohne die Lösung zu verraten.
// Ist ein Matt gesucht, geht es stattdessen darum, was dem Versuch zum Matt fehlt.
import { Chess, type Move } from 'chess.js'
import { SCHLECHT, beurteile, sobaldFest, type Zugurteil } from '../coach/einstufung'
import { mattMitSchach } from '../coach/matt'
import type { Niveau } from '../coach/niveau'
import { textZumZug } from '../coach/texte'
import { analyseEngine } from '../engine/engines'
import type { Ergebnis, Suche } from '../engine/EngineClient'
import { findeUci, sanDeutsch, uciVon } from '../game/notation'
import { FIGURNAMEN } from '../game/rules'
import { drohung, drohungText } from './angriff'

const VORHER = { bedenkzeitMs: 900, tiefe: 18 }
const NACHHER = { bedenkzeitMs: 700, tiefe: 16 }
/** Ab dieser Gewinnchance ist die Partie auch ohne das Matt gewonnen. */
const GEWONNEN = 90

let vorbereitet: { fen: string; ergebnis: Promise<Ergebnis | null>; verwerfen: () => void } | null = null
/** Die laufende Prüfung eines Versuchs. */
let nachsuche: Suche | null = null

/** Rechnet die Ausgangsstellung im Hintergrund vor, damit die Erklärung schnell da ist. */
export function bereiteVor(fen: string): Promise<Ergebnis | null> {
  if (vorbereitet?.fen === fen) return vorbereitet.ergebnis
  vorbereitet?.verwerfen()
  const suche = analyseEngine.suche({ fen, optionen: { MultiPV: 3 }, ...VORHER })
  vorbereitet = { fen, ergebnis: suche.ergebnis, verwerfen: suche.verwerfen }
  return suche.ergebnis
}

/** Beim Verlassen einer Aufgabe: Niemand wartet mehr auf ein Ergebnis. Ein laufendes Urteil wird null. */
export function verwerfeVorbereitung(): void {
  vorbereitet?.verwerfen()
  vorbereitet = null
  nachsuche?.verwerfen()
  nachsuche = null
}

/** Wie gut ist dieser Zug in dieser Stellung? null, wenn Stockfish nicht verfügbar ist. */
export async function beurteileVersuch(fen: string, zug: Move): Promise<Zugurteil | null> {
  const vorher = await bereiteVor(fen)
  if (!vorher || vorher.varianten.length === 0) return null
  const uci = uciVon(zug)
  const urteil = (nachher: Ergebnis | null) => beurteile({ fenVorher: fen, uci, vorher, nachher })
  // Gehört der Versuch zu den berechneten Varianten, ist er dort schon bewertet.
  if (vorher.varianten.some((v) => v.pv[0] === uci) || new Chess(zug.after).isGameOver()) return urteil(null)
  const fest = sobaldFest(urteil)
  const suche: Suche = analyseEngine.suche({ fen: zug.after, optionen: { MultiPV: 1 }, ...NACHHER, beiStand: (stand) => { if (fest(stand)) suche.stoppen() } })
  nachsuche = suche
  const nachher = await suche.ergebnis
  if (nachsuche === suche) nachsuche = null
  // Fällt Stockfish mittendrin aus, gibt es kein Urteil statt eines geratenen.
  return nachher && urteil(nachher)
}

/** Gründe in kurzen Sätzen. Leer, wenn Stockfish nicht verfügbar ist. `mattIn`: So schnell soll es matt sein. */
export async function erklaereFehler(fen: string, zug: Move, niveau: Niveau, mattIn?: number): Promise<string[]> {
  const urteil = await beurteileVersuch(fen, zug)
  if (!urteil) return []
  const allgemein = SCHLECHT.includes(urteil.bewertung)
    ? textZumZug(fen, uciVon(zug), urteil, { niveau }).warum
    : [`${sanDeutsch(zug.san)} ist spielbar, aber es gibt einen deutlich stärkeren Zug.`]
  return (mattIn && mattVerfehlt(zug, urteil, mattIn, allgemein)) || allgemein
}

/** Was fehlt dem Versuch zum Matt? null, wenn der Gegner selbst matt setzt oder sich nichts sicher sagen lässt. */
function mattVerfehlt(zug: Move, { mattNachher, gewinnNachher, folge }: Zugurteil, mattIn: number, allgemein: string[]): string[] | null {
  const name = sanDeutsch(zug.san)
  if (mattNachher !== null && mattNachher < 0) return null
  if (mattNachher) return [`${name} setzt auch matt, aber langsamer. Es geht ${mattIn === 1 ? 'sofort' : `in ${mattIn} Zügen`}.`]
  const danach = new Chess(zug.after)
  if (danach.isGameOver()) return null
  if (mattIn === 1 && !danach.isCheck()) return [`${name} gibt kein Schach. Matt geht nur mit Schach.`]
  const gewinnt = gewinnNachher >= GEWONNEN
  const antwort = folge[0] ? findeUci(danach, folge[0]) : null
  if (danach.isCheck()) return antwort && [`${name} ${gewinnt && mattIn > 1 ? 'gewinnt auch' : 'gibt Schach'}, aber ${ausweg(antwort)}.`]
  const droht = drohung(zug.after)
  if (!droht) {
    if (gewinnt) return [`${name} gewinnt auch, droht aber kein schnelles Matt.`]
    // Was der Versuch kostet, sagt der Coach. Dass ein Matt möglich war, steht schon in der Aufgabe.
    return [`${name} droht kein schnelles Matt.`, ...allgemein.filter((t) => !/^(Du konntest|Deine Gewinnchance|Die Bewertung)/.test(t))]
  }
  if (!antwort || nochMatt(antwort.after)) return null
  const abwehr = antwort.captured && antwort.to === zug.to ? ausweg(antwort) : `${sanDeutsch(antwort.san)} ${antwort.san.endsWith('+') ? 'kommt zuvor' : 'verhindert das'}`
  return [`${name} ${gewinnt ? 'gewinnt auch. Es droht' : 'droht'} ${drohungText(droht)}, aber ${abwehr}.`]
}

const nochMatt = (fen: string) => new Chess(fen).moves().some((z) => z.endsWith('#')) || mattMitSchach(fen) !== null

/** „der König weicht nach f8 aus“, „der Turm schlägt auf h7“, „der Läufer geht auf g7 dazwischen“ */
function ausweg({ piece, to, captured }: Move): string {
  const wer = `${piece === 'q' ? 'die' : 'der'} ${FIGURNAMEN[piece]}`
  if (captured) return `${wer} schlägt auf ${to}`
  return piece === 'k' ? `${wer} weicht nach ${to} aus` : `${wer} geht auf ${to} dazwischen`
}
