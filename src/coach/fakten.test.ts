import { describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { findeUci } from '../game/notation'
import { faktenSatz, zugFakten } from './fakten'

function nach(...zuege: string[]): Chess {
  const s = new Chess()
  for (const z of zuege) s.move(z)
  return s
}
function satz(spiel: Chess, uci: string, max = 2): string {
  const zug = findeUci(spiel, uci)
  if (!zug) throw new Error(`${uci} ist nicht erlaubt`)
  const verlauf = spiel.history({ verbose: true })
  return faktenSatz(zugFakten(spiel, zug, verlauf.at(-1) ?? null), max)
}

describe('Fakten zu einem Zug', () => {
  it('Entwicklung und Zentrum', () => {
    expect(satz(new Chess(), 'g1f3')).toBe('entwickelt den Springer und kontrolliert d4 und e5')
    expect(satz(new Chess(), 'e2e4')).toBe('besetzt das Zentrum und macht der Dame auf d1 und dem Läufer auf f1 den Weg frei')
  })
  it('Angriff auf eine ungedeckte Figur und deren Deckung', () => {
    expect(satz(nach('e4', 'e5'), 'g1f3')).toBe('entwickelt den Springer und greift den Bauern auf e5 an')
    expect(satz(nach('e4', 'e5', 'Nf3'), 'b8c6')).toBe('entwickelt den Springer und deckt den Bauern auf e5')
  })
  it('Fesselung nur, wenn dahinter wirklich etwas Wertvolleres steht', () => {
    expect(satz(nach('e4', 'e5', 'Nf3', 'Nc6'), 'f1b5')).not.toContain('fesselt')
    expect(satz(nach('e4', 'e5', 'Nf3', 'Nc6', 'd3', 'd6', 'a3', 'a6', 'h3', 'h6'), 'f1e2')).not.toContain('fesselt')
    expect(satz(nach('e4', 'e5', 'Nf3', 'Nc6', 'd3', 'd6'), 'c1g5')).toContain('greift die Dame auf d8 an')
    expect(satz(nach('e4', 'e5', 'Nf3', 'd6', 'd3', 'Nc6'), 'c1d2')).not.toContain('fesselt')
    const mitD6 = nach('e4', 'e5', 'Nf3', 'Nc6', 'Nc3', 'd6')
    expect(satz(mitD6, 'f1b5')).toContain('fesselt den Springer auf c6 an den König')
  })
  it('eigene Fesselung lösen, Zentrum stützen oder angreifen', () => {
    expect(satz(nach('d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5'), 'f8e7')).toBe('entwickelt den Läufer und löst die Fesselung des Springers auf f6')
    expect(satz(nach('d4', 'd5'), 'c2c4')).toContain('greift das Zentrum auf d5 an')
    expect(satz(nach('e4', 'e5'), 'd2d3')).toContain('stützt das Zentrum auf e4')
    // Auf d4 steht noch nichts, also gibt es dort nichts zu stützen.
    expect(satz(nach('e4'), 'c7c5')).toContain('kämpft um das Zentrumsfeld d4')
  })
  it('nennt dieselbe Figur nicht zweimal in einem Satz', () => {
    const s = satz(new Chess('4k3/8/8/4q3/8/8/8/R4K2 w - - 0 1'), 'a1e1')
    expect(s).toContain('fesselt die Dame auf e5 an den König')
    expect(s.match(/Dame/g)).toHaveLength(1)
  })
  it('sagt über dasselbe Feld nicht zweimal dasselbe', () => {
    expect(satz(new Chess(), 'b2b3')).toBe('macht dem Läufer auf c1 den Weg frei')
    expect(satz(nach('a3', 'Nf6'), 'f2f3')).toBe('nimmt dem Springer des Gegners das Feld e4')
  })
  it('Gabel mit Schach', () => {
    const s = new Chess('r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1')
    expect(satz(s, 'b5c7')).toContain('gabelt den König und den Turm auf a8')
  })
  it('Schlagen: Gewinn, Tausch, Zurückschlagen und Opfer', () => {
    expect(satz(nach('e4', 'e5', 'Nf3', 'Nf6', 'h3', 'h6'), 'f3e5')).toContain('gewinnt den Bauern auf e5')
    const spanisch = nach('e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6')
    expect(satz(spanisch, 'b5c6', 1)).toBe('tauscht den Läufer gegen den Springer auf c6')
    expect(satz(spanisch, 'b5c6')).toContain('gibt dem Gegner einen Doppelbauern auf der c-Linie')
    spanisch.move('Bxc6')
    expect(satz(spanisch, 'd7c6', 1)).toBe('schlägt auf c6 zurück')
    expect(satz(nach('e4', 'e5', 'Bc4', 'Nf6', 'd3', 'Be7'), 'c4f7', 1)).toBe('schlägt den Bauern auf f7 und opfert dafür den Läufer')
  })
  it('Matt steht allein, die Mattdrohung wird erkannt', () => {
    expect(satz(nach('f3', 'e5', 'g4'), 'd8h4')).toBe('setzt matt')
    expect(satz(nach('e4', 'e5', 'Bc4', 'Nc6'), 'd1h5')).toContain('droht Matt im nächsten Zug')
  })
  it('Rochade, Umwandlung und Schutz vor Schach', () => {
    expect(satz(nach('e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5'), 'e1g1', 1)).toBe('bringt den König in Sicherheit und den Turm ins Spiel')
    expect(satz(new Chess('8/P6k/8/8/8/8/8/K7 w - - 0 1'), 'a7a8q', 1)).toBe('verwandelt den Bauern in eine Dame')
    expect(satz(nach('e4', 'e5', 'd4', 'Bb4+'), 'c2c3', 1)).toBe('stellt sich zwischen den König und den Angreifer')
  })
  it('Turm auf offener Linie und Freibauer', () => {
    expect(satz(new Chess('4k3/pp6/8/8/8/8/PP6/R3K3 w - - 0 1'), 'a1d1', 1)).toBe('stellt den Turm auf die offene d-Linie')
    expect(satz(new Chess('8/8/3k4/P7/8/8/8/K7 w - - 0 1'), 'a5a6', 1)).toBe('rückt den Freibauern vor (noch 2 Felder bis zur Umwandlung)')
  })
  it('erkennt, wenn die Dame einem drohenden Angriff ausweicht', () => {
    expect(satz(nach('e4', 'c5', 'Qh5', 'e6'), 'h5e2', 1)).toBe('weicht dem Angriff Sf6 aus')
  })
  it('sagt ehrlich, wenn ein Zug nichts bewirkt', () => {
    expect(satz(nach('e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'O-O', 'Nf6'), 'f3e1')).toBe('ist ein ruhiger Zug ohne direkte Drohung')
  })
  it('nennt, was ruhige Züge vorbereiten', () => {
    // Die Idee der Spanischen Partie: Druck auf den Springer, der den Bauern e5 deckt.
    expect(satz(nach('e4', 'e5', 'Nf3', 'Nc6'), 'f1b5')).toBe('entwickelt den Läufer und greift den Springer auf c6 an, der den Bauern auf e5 deckt')
    expect(satz(nach('e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'O-O', 'Nf6'), 'g1h1', 1)).toBe('nimmt den König aus der Schusslinie des Läufers auf c5')
    expect(zugFakten(nach('e4', 'e5', 'Nf3', 'Nc6'), findeUci(nach('e4', 'e5', 'Nf3', 'Nc6'), 'f1c4')!).map((f) => f.text)).toContain('macht den Weg für die kurze Rochade frei')
    expect(satz(new Chess('3r2k1/pp3ppp/8/8/8/8/PP3PPP/3RR1K1 w - - 0 1'), 'e1e2', 1)).not.toContain('verdoppelt')
    expect(satz(new Chess('6k1/pp3ppp/8/8/8/8/PP1R1PPP/4R1K1 w - - 0 1'), 'e1d1', 1)).toMatch(/verdoppelt die Türme auf der d-Linie|offene d-Linie/)
    expect(satz(new Chess('r1bqk2r/pp3ppp/2n1pn2/3p4/1b1P4/2N1PN2/PP2BPPP/R1BQK2R w KQkq - 0 1'), 'e1g1', 1)).toContain('König in Sicherheit')
  })
  it('jeder Fakt zu 400 zufälligen Zügen nennt nur Figuren, die auf ihrem Feld stehen', () => {
    // Prüft „<Figur> auf <Feld>“ gegen die Stellung vor oder nach dem Zug.
    const typen: Record<string, string> = { Bauern: 'p', Springer: 'n', Läufer: 'b', Turm: 'r', Dame: 'q', König: 'k' }
    let same = 7
    const zufall = () => (same = (same * 16807) % 2147483647) / 2147483647
    let geprueft = 0
    let spiel = new Chess()
    for (let i = 0; i < 400; i++) {
      const zuege = spiel.moves({ verbose: true })
      if (zuege.length === 0 || spiel.isGameOver()) {
        spiel = new Chess()
        continue
      }
      const zug = zuege[Math.floor(zufall() * zuege.length)]
      const [vor, danach] = [new Chess(zug.before), new Chess(zug.after)]
      for (const f of zugFakten(spiel, zug)) {
        for (const [, name, feld] of f.text.matchAll(/(Bauern|Springer|Läufer|Turm|Dame|König) auf (?:den Außenposten )?([a-h][1-8])/g)) {
          const da = [vor.get(feld as never), danach.get(feld as never)].some((x) => x?.type === typen[name])
          expect(da, `${zug.san}: ${f.text} in ${zug.before}`).toBe(true)
          geprueft++
        }
      }
      spiel.move(zug.san)
    }
    expect(geprueft).toBeGreaterThan(100)
    // Viel Rechenarbeit: Langsame Rechner wie die von GitHub brauchen dafür mehr als die üblichen fünf Sekunden.
  }, 60_000)
})
