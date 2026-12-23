// Warum ein Zug nicht erlaubt ist. Anfänger lernen daraus mehr als aus einem bloßen „geht nicht“.
import { Chess, type PieceSymbol, type Square } from 'chess.js'

const SO_ZIEHT: Record<PieceSymbol, string> = {
  p: 'Ein Bauer zieht geradeaus nach vorn und schlägt schräg.',
  n: 'Ein Springer zieht zwei Felder geradeaus und eines zur Seite.',
  b: 'Ein Läufer zieht nur schräg und springt nicht über Figuren.',
  r: 'Ein Turm zieht nur gerade und springt nicht über Figuren.',
  q: 'Eine Dame zieht gerade oder schräg und springt nicht über Figuren.',
  k: 'Ein König zieht ein Feld weit und nie auf ein angegriffenes Feld.',
}

export function warumUnerlaubt(fen: string, von: Square, nach: Square): string {
  const spiel = new Chess(fen)
  const figur = spiel.get(von)
  if (!figur) return 'Auf diesem Feld steht keine Figur.'
  const ziel = spiel.get(nach)
  if (ziel?.color === figur.color) return 'Dort steht schon eine eigene Figur.'
  const gegner = figur.color === 'w' ? 'b' : 'w'
  const greiftAn = spiel.attackers(nach, figur.color).includes(von)
  const waereZug = figur.type === 'p'
    ? greiftAn ? Boolean(ziel) : !ziel && nach[0] === von[0] && Math.abs(Number(nach[1]) - Number(von[1])) === 1 && (Number(nach[1]) > Number(von[1])) === (figur.color === 'w')
    : greiftAn
  if (figur.type === 'k') {
    if (greiftAn) return `Auf ${nach} stünde dein König im Schach.`
    if (Math.abs(nach.charCodeAt(0) - von.charCodeAt(0)) === 2 && nach[1] === von[1]) return rochadeGrund(spiel, nach, gegner)
    return SO_ZIEHT.k
  }
  if (spiel.isCheck()) return 'Dein König steht im Schach. Wehr das zuerst ab.'
  if (waereZug) return 'Die Figur ist gefesselt: Danach stünde dein König im Schach.'
  return SO_ZIEHT[figur.type]
}

function rochadeGrund(spiel: Chess, nach: Square, gegner: 'w' | 'b'): string {
  if (spiel.isCheck()) return 'Im Schach darfst du nicht rochieren.'
  const reihe = nach[1]
  const kurz = nach[0] === 'g'
  const farbe = gegner === 'w' ? 'b' : 'w'
  const recht = spiel.getCastlingRights(farbe)
  if (!(kurz ? recht.k : recht.q)) return 'Die Rochade geht nicht mehr: König oder Turm haben schon gezogen.'
  const zwischen = (kurz ? ['f', 'g'] : ['b', 'c', 'd']).map((l) => (l + reihe) as Square)
  if (zwischen.some((f) => spiel.get(f))) return 'Zwischen König und Turm steht noch eine Figur.'
  return 'Der König darf bei der Rochade kein angegriffenes Feld betreten.'
}
