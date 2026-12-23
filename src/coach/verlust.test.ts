import { Chess, type Move } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { beurteile } from './einstufung'
import { analyse } from './testhilfe'
import { niveauAusStufenname } from './niveau'
import { textZumZug } from './texte'
import { folgenUnterschied } from './vergleich'

type Zeile = [number | `#${number}`, ...string[]]

/** Coach-Text zu einem Zug. `beste` und `folge` stehen für die Fortsetzungen von Stockfish. */
function text(fen: string, uci: string, beste: Zeile, folge: Zeile, vorzug: Move | null = null) {
  const u = beurteile({ fenVorher: fen, uci, vorher: analyse(beste), nachher: analyse(folge), vorzug })!
  return { urteil: u, ...textZumZug(fen, uci, u, { vorzug }) }
}
const zug = (fen: string, from: string, to: string) => new Chess(fen).move({ from, to })

describe('Verlust: Der Coach sagt, welche Figur verloren geht und warum', () => {
  it('Dame schlägt einen gedeckten Bauern', () => {
    const t = text('r1bqkbnr/pppp1ppp/2n5/4p2Q/4P3/8/PPPP1PPP/RNB1KBNR w KQkq - 2 3', 'h5e5', [0, 'h5d1', 'g8f6', 'b1c3'], [900, 'c6e5', 'd2d4', 'e5c6', 'g1f3'])
    expect(t.warum).toEqual(['Deine Dame geht verloren: Der Springer auf c6 schlägt sie auf e5. Dafür bekommst du nur einen Bauern.'])
    expect(t.lernhinweis).toBe('Zähl vor jedem Schlagen: Wer deckt das Feld, und was ist deine Figur wert?')
  })

  it('der eigene Zug öffnet die Linie', () => {
    const t = text('r1bqk2r/pppp1ppp/2n2n2/2b1p1B1/2B1P3/3P1N2/PPP2PPP/RN1QK2R b KQkq - 0 5', 'f6h5', [0, 'h7h6', 'g5h4', 'd7d6'], [900, 'g5d8', 'e8d8', 'b1c3'])
    expect(t.warum[0]).toBe('Damit machst du dem Läufer auf g5 den Weg frei: Er schlägt deine Dame auf d8. Dafür bekommst du nur einen Läufer.')
    expect(t.lernhinweis).toContain('welche Linie oder Diagonale du damit öffnest')
  })

  it('die wegziehende Figur hatte etwas gedeckt', () => {
    const t = text('6k1/5ppp/2n5/8/3B4/5N2/5PPP/6K1 w - - 0 1', 'f3g5', [300, 'd4e3', 'g8f8'], [0, 'c6d4', 'g1f1', 'g8f8'])
    expect(t.warum).toEqual(['Auf f3 hat dein Springer den Läufer auf d4 gedeckt. Jetzt schlägt ihn der Springer auf c6. Dafür bekommst du nichts.'])
    expect(t.lernhinweis).toBe('Bevor eine Figur wegzieht, frag dich: Was hat sie bisher gedeckt?')
  })

  it('eine Figur stellt sich zwischen Angegriffenen und Beschützer', () => {
    // Der Turm a8 deckt den Turm c8, bis der Springer auf b8 dazwischensteht.
    const t = text('r1r3k1/pQ2ppbp/2n3p1/8/8/4P2P/PP3PP1/3R1RK1 b - - 0 18', 'c6b8', [-100, 'c8b8', 'b7c6', 'b8b2'], [900, 'b7c8', 'g7f8', 'c8c4'])
    expect(t.warum[0]).toBe('Dein Springer steht auf b8 im Weg: Der Turm auf a8 deckt den Turm auf c8 nicht mehr. Jetzt schlägt ihn die Dame auf b7. Dafür bekommst du nichts.')
  })

  it('ein übersehener Angriff wird nur genannt, wenn der Gegner die Figur auch nimmt', () => {
    const fen = 'rnbqkb1r/pppp1ppp/5n2/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 2 3'
    const nimmt = text(fen, 'a2a3', [30, 'b1c3', 'b8c6', 'g1f3'], [120, 'f6e4', 'd1e2', 'e4f6', 'e2e5', 'f8e7'])
    expect(nimmt.warum[0]).toBe('Der Bauer auf e4 war schon vorher angegriffen und bleibt es.')
    const anders = text(fen, 'a2a3', [30, 'b1c3', 'b8c6', 'g1f3'], [120, 'd7d5', 'e4d5', 'f6d5'])
    expect(anders.warum.join(' ')).not.toContain('angegriffen')
  })

  it('kostet der Verlust erst eine Zugfolge, steht der Weg dabei', () => {
    // Nach dem Königszug gabelt der Springer König und Turm.
    const t = text('r1b1k2r/ppp2ppp/8/3N4/8/8/PPP2PPP/R3KB1R b KQkq - 0 12', 'e8f8', [-50, 'e8d8', 'e1c1', 'c8d7'], [500, 'd5c7', 'a8b8', 'e1c1', 'c8e6', 'c7e6', 'f7e6'])
    expect(t.warum.join(' ')).toContain('Dein Bauer')
  })

  it('bleibt die Dame des Gegners stehen, steht das vor kleineren Verlusten', () => {
    const t = text('rnbqkbnr/ppp2ppp/8/3pp1B1/3P4/8/PPP1PPPP/RN1QKBNR w KQkq - 0 3', 'b2b3', [900, 'g5d8', 'e8d8', 'd4e5'], [100, 'd8g5', 'd4e5', 'g5e5'])
    expect(t.warum.join(' ')).toContain('Du lässt dir die Dame auf d8 entgehen.')
  })

  it('behauptet keinen Verlust, wenn Stockfish kaum einen Unterschied sieht', () => {
    // Die Folge bricht ab, bevor Weiß die Figur zurückholt. Die Bewertung ändert sich nur wenig.
    const t = text('rnbqkb1r/pppp1ppp/5n2/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3', 'f1c4', [60, 'f3e5', 'd7d6', 'e5f3'], [30, 'f6e4', 'b1c3', 'e4c3'])
    expect(t.warum.join(' ')).not.toMatch(/verlierst|geht verloren|entgehen/)
  })

  it('schlägst du nicht zurück, steht die Figur beim Namen', () => {
    const davor = zug('r2qk1nr/ppp1bp1p/2np2p1/3Np3/2B1P1b1/5N1P/PPPP1PP1/R1BQ1RK1 b kq - 0 7', 'g4', 'h3')
    const t = text(davor.after, 'd2d3', [420, 'g2h3', 'g6g5', 'd2d4', 'd8d7'], [0, 'h3g4', 'c2c3', 'f7f5'], davor)
    expect(t.warum.slice(0, 2)).toEqual(['Der Gegner hat gerade auf h3 geschlagen, und du schlägst nicht zurück.', 'Damit lässt du dir den Läufer auf h3 entgehen.'])
    // Der geschlagene Läufer will nicht mehr nach g4.
    expect(t.besser?.text).toBe('Schlägt auf h3 zurück. Am Ende gewinnst du einen Läufer.')
  })

  it('zählt mit, was erst nach einem Zwischenzug zurückkommt', () => {
    const t = text('r2q1knr/ppp1NB1p/2np2p1/4p3/4P3/3P1b2/PPP2P2/R1BQ1RK1 w - - 1 11', 'e7d5', [-120, 'd1f3', 'c6d4', 'f3d1'], [800, 'f3d1', 'f2f4', 'd8h4', 'f1d1', 'c6d4'])
    expect(t.warum[0]).toBe('Deine Dame auf d1 war schon vor deinem Zug angegriffen. Jetzt schlägt sie der Läufer auf f3. Dafür bekommst du nur einen Läufer.')
  })

  it('eine verpasste Chance steht vor dem, was danach verloren geht', () => {
    const t = text('3r2k1/5ppp/8/8/1b6/8/3R1PPP/3R2K1 w - - 0 1', 'h2h3', [900, 'd2d8', 'b4f8', 'd8d7'], [-150, 'd8d2', 'd1d2', 'b4d2'])
    expect(t.warum).toEqual(['Du lässt dir den Turm auf d8 entgehen.', 'Der Gegner spielt Txd2 und holt sich dann mit Lxd2 einen Turm.'])
  })

  it('bei der Rochade verlässt auch der Turm sein Feld', () => {
    const t = text('4k3/8/4b3/8/8/8/P7/R3K3 w Q - 0 1', 'e1c1', [300, 'a2a4', 'e8d7'], [0, 'e6a2', 'd1d4', 'a2e6'])
    expect(t.warum[0]).toBe('Auf a1 hat dein Turm den Bauern auf a2 gedeckt. Jetzt schlägt ihn der Läufer auf e6.')
  })

  it('sagt nicht „nichts“, wenn später ein Turm zurückkommt', () => {
    const t = text('4k3/1p4br/8/8/8/8/6P1/R3K2R w - - 0 1', 'g2g3', [500, 'h1h7', 'g7a1', 'h7b7'], [100, 'g7a1', 'e1d2', 'e8d8', 'h1h7', 'a1e5', 'h7h1', 'e5g3', 'd2e2'])
    expect(t.warum.join(' ')).not.toContain('Dafür bekommst du')
  })

  it('„Danach“ steht direkt hinter dem Zug, auf den es sich bezieht', () => {
    // Schwarz nimmt den Läufer auf g5 nicht und verliert nach dem Schach noch einen Bauern.
    const t = text('r3k2r/ppp2ppp/8/3N2q1/8/6B1/PPP2PPP/R2QKB1R b KQkq - 0 12', 'g5g6', [-300, 'e8c8', 'c2c4', 'h8e8'], [900, 'd5c7', 'e8e7', 'c7a8', 'h8a8'])
    const nach = t.warum.findIndex((s) => s.startsWith('Danach holt sich der Gegner'))
    expect(t.warum[nach - 1]).toMatch(/^Darauf ist /)
  })

  it('nennt den verlorenen Turm und nicht den Bauern auf dem Weg dorthin', () => {
    const davor = zug('rn2kbnr/pppb1ppp/4p3/1B6/3Pp2q/2N5/PPP1QPPP/R1B1K1NR w KQkq - 4 6', 'e2', 'e4')
    const t = text(davor.after, 'h4d8', [600, 'h4e4', 'c3e4', 'd7b5', 'e4c3', 'b5c6'], [250, 'e4b7', 'a7a6', 'b7a8', 'a6b5', 'g1f3'], davor)
    expect(t.warum.join(' ')).toContain('mit Dxa8 einen Turm. Dafür bekommst du nur einen Läufer.')
  })

  it('neben einem ausgelassenen Matt ist Material nebensächlich', () => {
    const t = text('r2q4/pp3kBp/3pN1p1/8/3nP3/3P1b2/PPP2P2/R3QRK1 b - - 2 18', 'd8d7', ['#3', 'd8h4'], [-220, 'e1b4', 'd4e6', 'g7h6', 'g6g5'])
    expect(t.warum[0]).toBe('Du konntest in 3 Zügen matt setzen. Nach Dd7 geht das nicht mehr.')
    expect(t.warum.join(' ')).not.toMatch(/gewinnst|entgehen/)
  })

  it('bei drohendem Matt zählt nur das Matt', () => {
    const t = text('rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2', 'g2g4', [-60, 'e2e4', 'd7d5'], ['#1', 'd8h4'])
    expect(t.warum).toEqual(['Nach g4 setzt Dh4# matt.'])
  })
})

describe('Der Coach sagt nichts zweimal', () => {
  it('nennt den Angriff auf die frühe Dame nur einmal', () => {
    const t = text('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', 'd1h5', [30, 'g1f3', 'b8c6', 'f1b5'], [40, 'g8f6', 'h5e5', 'f8e7', 'e5g3'])
    expect(t.warum[0]).toBe('Die Dame kommt früh heraus, und vier Leichtfiguren stehen noch auf der Grundreihe.')
    expect(t.warum.join(' ').match(/Sf6/g)).toHaveLength(1)
  })

  it('der bessere Zug wiederholt nicht den Unterschied aus der Begründung', () => {
    const t = text('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', 'd1h5', [30, 'g1f3', 'b8c6', 'f1b5'], [40, 'g8f6', 'h5e5', 'f8e7', 'e5g3'])
    expect(t.warum.join(' ')).toContain('wäre eine Figur mehr im Spiel')
    expect(t.besser?.text).not.toContain('eine Figur mehr ins Spiel')
  })
})

describe('Der Coach behauptet nur, was er weiß', () => {
  const fen = '6k1/5ppp/2n5/8/3B4/5N2/5PPP/6K1 w - - 0 1'
  const u = (gewinnDavor?: number) => beurteile({ fenVorher: fen, uci: 'f3g5', vorher: analyse([300, 'd4e3', 'g8f8']), nachher: analyse([0, 'c6d4', 'g1f1', 'g8f8']), gewinnDavor })!
  it('nennt den letzten Zug des Gegners nur dann einen Fehler, wenn die Bewertung davor bekannt ist', () => {
    expect(u().bewertung).toBe('verpasst')
    expect(textZumZug(fen, 'f3g5', u()).warum.join(' ')).not.toContain('Zug des Gegners')
    expect(u(50).bewertung).toBe('verpasst')
    expect(textZumZug(fen, 'f3g5', u(50)).warum[0]).toBe('Der letzte Zug des Gegners war ein Fehler. Sg5 nutzt ihn nicht aus.')
  })
  it('ein Freibauer, der nur weiter vorn steht, ist kein neuer', () => {
    const unterschied = folgenUnterschied('6k1/7p/8/8/8/8/P7/6K1 w - - 0 1', ['a2a4', 'g8f7', 'a4a5', 'f7e6'], ['g1f2', 'h7h6', 'f2e3', 'h6h5'], 'w')
    expect(unterschied.filter((u) => u.thema === 'freibauer')).toEqual([])
  })
  it('kennt die Stufennamen aus älteren Partien', () => {
    expect(niveauAusStufenname('Mittel schwer')).toBe('mittel')
    expect(niveauAusStufenname('Eher schwer')).toBe('mittel')
    expect(niveauAusStufenname('Mittel leicht')).toBe('einfach')
  })
})
