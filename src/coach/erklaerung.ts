// Erklärungen des Coachs: Warum ein Zug besser ist, welche Idee dahintersteckt,
// wie die nächsten Züge aussehen und welcher Plan sinnvoll ist.
// Jede Aussage wird aus der echten Stellung berechnet, nichts ist frei erfunden.
import { Chess, type Move, type Square } from 'chess.js'
import { FIGUR_AKK, FIGURNAMEN } from '../game/rules'
import { ZENTRUM, schwacheFelder, zentrumsKontrolle } from '../lernen/felder'

/** Was ein Zug in der Stellung bewirkt, als kurze Sätze mit echten Feldern. */
export function beschreibeZug(vorher: Chess, zug: Move): string[] {
  const gruende: string[] = []
  const nachher = new Chess(vorher.fen())
  nachher.move({ from: zug.from, to: zug.to, promotion: zug.promotion } as never)
  const gegner = zug.color === 'w' ? 'b' : 'w'

  if (zug.san.includes('#')) gruende.push('Er setzt den König matt.')
  else if (zug.san.includes('+')) gruende.push('Er gibt Schach und zwingt den Gegner zu reagieren.')

  if (zug.flags.includes('k') || zug.flags.includes('q')) {
    gruende.push('Die Rochade bringt den König in Sicherheit und verbindet die Türme.')
  }
  if (zug.promotion) {
    gruende.push(`Der Bauer wird zu ${FIGURNAMEN[zug.promotion]}: mehr Material auf dem Brett.`)
  }
  if (zug.captured) {
    gruende.push(`Er schlägt ${FIGUR_AKK[zug.captured]} auf ${zug.to}.`)
  }

  // Entwicklung: Leichte Figur verlässt die Grundreihe
  const grundreihe = zug.color === 'w' ? '1' : '8'
  if ((zug.piece === 'n' || zug.piece === 'b') && zug.from[1] === grundreihe) {
    gruende.push(
      `${FIGURNAMEN[zug.piece]} verlässt die Grundreihe und wird aktiv: so entwickelst du deine Figuren.`,
    )
  }

  // Zentrum: Figur besetzt oder greift eines der vier Zentralfelder an
  if (ZENTRUM.includes(zug.to as Square)) {
    gruende.push(
      zug.piece === 'p'
        ? `Der Bauer besetzt ${zug.to} und gewinnt Platz in der Mitte.`
        : `${FIGURNAMEN[zug.piece]} steht auf ${zug.to}, einem Zentralfeld.`,
    )
  }

  // Sicherheit: Steht die Figur nach dem Zug ungedeckt unter Angriff?
  if (zug.piece !== 'k') {
    const angreifer = nachher.attackers(zug.to as Square, gegner)
    const verteidiger = nachher.attackers(zug.to as Square, zug.color)
    if (angreifer.length > 0 && verteidiger.length === 0 && !zug.captured) {
      gruende.push(`Vorsicht: ${FIGURNAMEN[zug.piece]} auf ${zug.to} steht ungedeckt unter Angriff.`)
    }
  }

  if (gruende.length === 0) gruende.push('Ein ruhiger Zug, der die Stellung nicht verändert.')
  return gruende
}

/** Warum der beste Zug besser ist als der gespielte, aus den Eigenschaften beider Züge. */
export function warumBesser(vorher: Chess, gespielt: string, beste: string | null): string[] {
  if (!beste || beste === gespielt) return []
  const bester = findeZug(vorher, beste)
  const gespielterZug = findeZug(vorher, gespielt)
  if (!bester) return []
  const saetze = beschreibeZug(vorher, bester).map((s) => s)
  const aufbau = [`Der bessere Zug ${bester.san} ist stärker, weil:`, ...saetze.map((s) => `• ${s}`)]
  if (gespielterZug) {
    const nachher = new Chess(vorher.fen())
    nachher.move({ from: gespielterZug.from, to: gespielterZug.to, promotion: gespielterZug.promotion } as never)
    const gegner = gespielterZug.color === 'w' ? 'b' : 'w'
    const angreifer = nachher.attackers(gespielterZug.to as Square, gegner)
    const verteidiger = nachher.attackers(gespielterZug.to as Square, gespielterZug.color)
    if (gespielterZug.piece !== 'k' && angreifer.length > 0 && verteidiger.length === 0 && !gespielterZug.captured) {
      aufbau.push(
        `Dein Zug ${gespielterZug.san} lässt ${FIGURNAMEN[gespielterZug.piece]} auf ${gespielterZug.to} ungedeckt.`,
      )
    }
  }
  return aufbau
}

export interface Idee {
  /** Zugnummer, z. B. "12." oder "12…" für Schwarz. */
  nummer: string
  san: string
  wer: 'Du' | 'Gegner'
  text: string[]
}

/** Die nächsten Züge laut Stockfish (Hauptvariante), mit Erklärung je Zug. Bis zu zehn Halbzüge. */
export function ideen(vorher: Chess, hauptvariante: string[]): Idee[] {
  const spiel = new Chess(vorher.fen())
  const liste: Idee[] = []
  for (const uci of hauptvariante.slice(0, 10)) {
    const zug = findeZug(spiel, uci)
    if (!zug) break
    const nummer = `${spiel.moveNumber()}${zug.color === 'w' ? '.' : '…'}`
    const text = beschreibeZug(spiel, zug)
    liste.push({ nummer, san: zug.san, wer: zug.color === vorher.turn() ? 'Du' : 'Gegner', text })
    spiel.move({ from: zug.from, to: zug.to, promotion: zug.promotion } as never)
  }
  return liste
}

/** Der Plan für die Seite am Zug, aus Entwicklung, Rochade, Zentrum und schwachen Feldern. */
export function strategie(vorher: Chess): string[] {
  const farbe = vorher.turn()
  const gegner = farbe === 'w' ? 'b' : 'w'
  const saetze: string[] = []
  const grund = farbe === 'w' ? '1' : '8'

  const nochAufGrundreihe = vorher
    .board()
    .flat()
    .filter((f) => f && f.color === farbe && (f.type === 'n' || f.type === 'b') && f.square[1] === grund).length
  if (nochAufGrundreihe > 0) {
    saetze.push(
      `${nochAufGrundreihe} ${nochAufGrundreihe === 1 ? 'leichte Figur steht' : 'leichte Figuren stehen'} noch auf der Grundreihe. Entwickle sie vor dem Angriff.`,
    )
  }

  const rechte = vorher.fen().split(' ')[2]
  const eigeneRechte = farbe === 'w' ? /[KQ]/.test(rechte) : /[kq]/.test(rechte)
  const koenig = vorher.board().flat().find((f) => f && f.color === farbe && f.type === 'k')
  if (koenig && eigeneRechte) {
    saetze.push('Die Rochade ist noch möglich. Ein sicherer König macht den Angriff des Gegners schwerer.')
  } else if (koenig && !eigeneRechte && (koenig.square === 'g1' || koenig.square === 'c1' || koenig.square === 'g8' || koenig.square === 'c8')) {
    saetze.push('Dein König steht nach der Rochade in Sicherheit.')
  }

  const kontrolle = zentrumsKontrolle(vorher)
  const eigene = kontrolle.filter((k) => (farbe === 'w' ? k.weiss > k.schwarz : k.schwarz > k.weiss)).length
  saetze.push(
    `Du kontrollierst ${eigene} von 4 Zentralfeldern. ${eigene >= 2 ? 'Halte die Mitte.' : 'Versuche, mehr Figuren auf die Mitte zu bringen.'}`,
  )

  const schwach = schwacheFelder(vorher, gegner, true).concat(schwacheFelder(vorher, gegner, false))
  if (schwach.length > 0) {
    saetze.push(`Im gegnerischen Lager sind ${schwach.slice(0, 3).join(', ')} schwach. Dort kannst du ansetzen.`)
  }

  return saetze
}

function findeZug(stellung: Chess, uci: string): Move | null {
  return (
    stellung
      .moves({ verbose: true })
      .find((z) => z.from + z.to + (z.promotion ?? '') === uci) ?? null
  )
}
