// Tipps in drei Stufen: erst die Idee, dann die Figur, zuletzt der Zug.
// Alles stammt aus dem besten Zug von Stockfish und den Fakten zu diesem Zug.
import { Chess, type Move } from 'chess.js'
import type { Ergebnis } from '../engine/EngineClient'
import { findeUci, sanDeutsch } from '../game/notation'
import { alsSatz, type FaktArt } from './fakten'
import { gepruefteFakten } from './folge'
import { DEINEN } from './sprache'

export interface Tipp {
  text: string
  /** Ab Stufe 2: Feld der Figur, die ziehen soll. */
  feld?: string
  /** Stufe 3: der Zug. */
  pfeil?: { von: string; nach: string }
}

const IDEE: Record<FaktArt, string> = {
  matt: 'Du kannst sofort matt setzen. Prüf jedes Schach.',
  mattdrohung: 'Du kannst ein Matt drohen.',
  schach: 'Prüf alle Züge, die Schach geben.',
  umwandlung: 'Einer deiner Bauern steht kurz vor dem Ziel.',
  gewinnt: 'Du kannst Material gewinnen. Prüf alle Schlagzüge.',
  zurueck: 'Der Gegner hat geschlagen. Hol dir das Material zurück.',
  tausch: 'Hier hilft dir ein Tausch.',
  opfer: 'Der beste Zug sieht auf den ersten Blick aus wie ein Verlust.',
  gabel: 'Eine deiner Figuren kann zwei Ziele auf einmal angreifen.',
  fesselung: 'Du kannst eine gegnerische Figur fesseln.',
  abzug: 'Zieht eine Figur weg, wird der Weg für eine andere frei.',
  angriff: 'Du kannst etwas angreifen und den Gegner beschäftigen.',
  weicht: 'Eine deiner wertvollen Figuren steht unsicher. Such ihr einen besseren Platz.',
  rettet: 'Eine deiner Figuren ist in Gefahr. Bring sie in Sicherheit.',
  deckt: 'Eine deiner Figuren braucht Schutz.',
  abwehr: 'Dein König steht im Schach. Vergleich alle Möglichkeiten, das Schach abzuwehren.',
  rochade: 'Denk an die Sicherheit deines Königs.',
  entwicklung: 'Eine Figur wartet noch auf ihrem Startfeld.',
  fianchetto: 'Einer deiner Läufer sucht eine lange Diagonale.',
  zentrum: 'Kämpf um die Mitte des Bretts.',
  oeffnet: 'Mach einer eingesperrten Figur den Weg frei.',
  linie: 'Einer deiner Türme könnte aktiver stehen.',
  freibauer: 'Dein Freibauer will nach vorn.',
  aussenposten: 'Es gibt ein starkes Feld, von dem dich kein Bauer vertreibt.',
  verhindert: 'Nimm dem Gegner ein gutes Feld weg.',
  luftloch: 'Dein König braucht ein Fluchtfeld.',
  koenig: 'Im Endspiel ist auch der König eine starke Figur.',
  entfesselt: 'Eine deiner Figuren ist gefesselt. Befrei sie.',
  struktur: 'Mit dem richtigen Tausch schwächst du die Bauern des Gegners.',
  druck: 'Eine gegnerische Figur ist gefesselt. Greif sie noch einmal an.',
  koenigsangriff: 'Richte eine Figur auf den gegnerischen König.',
  raum: 'Ein Bauer kann dir mehr Platz verschaffen.',
  stuetzt: 'Der Gegner drückt auf eine deiner Figuren. Gib ihr mehr Halt.',
  rochadeweg: 'Mach den Weg für die Rochade frei.',
  sturm: 'Schieb einen Bauern gegen den gegnerischen König vor.',
  schusslinie: 'Eine gegnerische Figur zielt über eine andere hinweg auf deinen König oder deine Dame.',
  schachschutz: 'Dein König steht auf einem Feld, auf dem ihm bald Schach droht.',
  vorbereitet: 'Bereite deinen nächsten Vorstoß erst mit einem ruhigen Zug vor.',
  unterwegs: 'Eine deiner Figuren braucht zwei Züge bis zu ihrem besten Feld. Mach den ersten.',
  mobilitaet: 'Eine deiner Figuren hat zu wenig Platz. Gib ihr ein besseres Feld.',
  ruhig: 'Hier gibt es nichts zu erobern. Verbessere die Figur, die am schlechtesten steht.',
}

export function tipps(fen: string, analyse: Ergebnis, vorzug?: Move | null): Tipp[] {
  const spiel = new Chess(fen)
  const beste = analyse.varianten[0]
  const uci = beste?.pv[0] ?? analyse.bestzug
  const zug = uci ? findeUci(spiel, uci) : null
  if (!zug) return []
  const fakten = gepruefteFakten(zug, beste?.pv.slice(1) ?? [], vorzug)
  const matt = beste?.matt !== undefined && beste.matt > 1 ? `Du kannst in ${beste.matt} Zügen matt setzen. Such zuerst nach einem Schach.` : null
  // Gibt der Mattzug kein Schach, wäre „such nach einem Schach“ falsch.
  const idee = matt && !zug.san.includes('+') ? matt.replace(' Such zuerst nach einem Schach.', '') : matt
  return [
    { text: idee ?? IDEE[fakten[0]?.art ?? 'ruhig'] },
    { text: `Schau auf ${DEINEN[zug.piece]} auf ${zug.from}. Wo stünde ${zug.piece === 'q' ? 'sie' : 'er'} besser?`, feld: zug.from },
    { text: `Spiel ${sanDeutsch(zug.san)}: ${alsSatz(fakten)}`, feld: zug.from, pfeil: { von: zug.from, nach: zug.to } },
  ]
}
