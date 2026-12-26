// Für scripts/aufgaben.mjs und scripts/matts.mjs: Was steht am Ende der Lösung auf dem Brett?
import { Chess } from 'chess.js'
import { mattAus } from '../src/taktik/matt.ts'
import { nurEchteMattbilder } from '../src/taktik/mattbild.ts'

/** Zerlegt das Matt am Ende. Von den Mattbildern der Datenbank bleiben nur die, die dort wirklich zu sehen sind. */
export function schluss(fen, zuege, themen) {
  const matt = mattAus(nachZuegen(fen, zuege.split(' ')))
  return { matt, themen: nurEchteMattbilder(themen, matt) }
}

export function nachZuegen(fen, zuege) {
  const spiel = new Chess(fen)
  for (const u of zuege) spiel.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] })
  return spiel.fen()
}
