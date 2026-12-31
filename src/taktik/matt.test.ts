import { describe, expect, it } from 'vitest'
import { Chess, type Square } from 'chess.js'
import { ladeAlles } from './aufgaben'
import { mattAus, mattPfeile, type Matt } from './matt'
import { nurEchteMattbilder } from './mattbild'
import { mattRollen, mattTitel } from './mattText'
import { THEMEN, type Thema } from './themen'

/** Matt durch Weiß, Schwarz am Zug. */
const matt = (brett: string): Matt => mattAus(`${brett} b - - 0 1`)!
const saetze = (brett: string) => mattRollen(matt(brett)).map((r) => r.text)
const pfeile = (brett: string) => mattPfeile(matt(brett)).map((p) => p.von + p.nach)

describe('Welche Figuren setzen matt?', () => {
  it('eine Figur allein', () => {
    expect(mattTitel(matt('3R2k1/5ppp/8/8/8/8/8/6K1'))).toBe('Matt nur mit dem Turm')
    expect(saetze('3R2k1/5ppp/8/8/8/8/8/6K1')).toEqual(['Dein Turm gibt Schach und nimmt dem König alle freien Felder.'])
    expect(saetze('6rk/5Npp/8/8/8/8/8/6K1')).toEqual(['Dein Springer gibt Schach. Der König ist von eigenen Figuren umstellt.'])
  })

  it('eine Figur deckt die andere, unbeteiligte Figuren bleiben weg', () => {
    const brett = '6k1/6Qp/5P2/8/8/8/PP6/RN4K1'
    expect(mattTitel(matt(brett))).toBe('Matt mit Dame und Bauer')
    expect(saetze(brett)).toEqual(['Deine Dame gibt Schach.', 'Dein Bauer deckt die Dame.'])
    // Die Dame steht direkt neben dem König und braucht keinen Pfeil.
    expect(pfeile(brett)).toEqual(['f6g7'])
  })

  it('zwei gleiche Figuren werden mit ihrem Feld genannt', () => {
    expect(mattTitel(matt('R5k1/1R6/8/8/8/8/8/6K1'), 'Treppenmatt')).toBe('Treppenmatt mit zwei Türmen')
    expect(saetze('R5k1/1R6/8/8/8/8/8/6K1')).toEqual(['Dein Turm auf a8 gibt Schach.', 'Dein Turm auf b7 nimmt dem König f7, g7 und h7.'])
    expect(saetze('5rk1/6RR/8/8/8/8/8/6K1')).toEqual(['Dein Turm auf g7 gibt Schach.', 'Dein Turm auf h7 deckt den anderen Turm und nimmt dem König h8.'])
    expect(saetze('5Rk1/4P1p1/8/8/8/8/8/6KR')).toContain('Dein Bauer deckt den Turm auf f8.')
    // Drei Felder auf einer Linie, ein Pfeil.
    expect(pfeile('R5k1/1R6/8/8/8/8/8/6K1')).toEqual(['a8g8', 'b7h7'])
  })

  it('der eigene König hilft mit', () => {
    expect(mattTitel(matt('3k3R/8/3K4/8/8/8/8/8'))).toBe('Matt mit Turm und König')
    expect(saetze('3k3R/8/3K4/8/8/8/8/8')).toEqual(['Dein Turm gibt Schach.', 'Dein König nimmt dem gegnerischen König c7, d7 und e7.'])
    expect(saetze('4k3/4Q3/4K3/8/8/8/8/8')).toEqual(['Deine Dame gibt Schach.', 'Dein König deckt die Dame.'])
  })

  it('ein Verteidiger ist gefesselt oder kommt nicht vorbei', () => {
    expect(saetze('6rk/6p1/7R/8/8/8/1B6/6K1')).toEqual(['Dein Turm gibt Schach.', 'Dein Läufer fesselt den Bauern auf g7.'])
    expect(saetze('4R2k/6pp/8/5P2/8/8/5r2/6K1')).toEqual(['Dein Turm gibt Schach.', 'Dein Bauer verstellt dem Turm auf f2 den Weg.'])
  })

  it('durch eine eigene Figur hindurch hilft niemand', () => {
    // Der Turm f1 steht hinter dem Bauern f2. Die Dame auf f7 deckt der Springer.
    expect(saetze('r2qk2r/pp3Qp1/3bp3/3pN2p/2nP2b1/2P3P1/PP3PBP/R1B2RK1')).toEqual(['Deine Dame gibt Schach.', 'Dein Springer deckt die Dame.'])
    // Der Turm h1 steht hinter dem Bauern h4. Die Dame auf h7 deckt der Läufer.
    expect(saetze('r4rk1/5ppQ/4b3/p1p5/7P/3B4/PPPq1PP1/R4K1R')).toEqual(['Deine Dame gibt Schach.', 'Dein Läufer deckt die Dame.'])
    // Steht hinter dem gefesselten Bauern erst eine eigene Figur, fesselt nur die vordere.
    expect(saetze('6rk/6p1/7R/8/8/2Q5/1B6/6K1')).toEqual(['Dein Turm gibt Schach.', 'Deine Dame fesselt den Bauern auf g7.'])
  })

  it('auch eine Figur, die nicht mithilft, muss gedeckt sein, wenn der König sie schlagen könnte', () => {
    // Auf g4 steht ein weißer Bauer neben dem König h4.
    expect(saetze('8/1p6/2p4Q/1p4p1/1P4Pk/Pq5P/7K/8')).toEqual(['Deine Dame gibt Schach.', 'Dein König nimmt dem gegnerischen König g3.', 'Dein Bauer deckt den Bauern auf g4.'])
  })

  it('Doppelschach', () => {
    expect(mattTitel(matt('3qkb2/5p2/8/1B6/8/8/8/4R1K1'))).toBe('Matt mit Turm und Läufer')
    expect(saetze('3qkb2/5p2/8/1B6/8/8/8/4R1K1')).toEqual(['Dein Läufer gibt Schach.', 'Dein Turm gibt zugleich Schach.'])
  })

  it('kein Matt, keine Erklärung', () => {
    expect(mattAus('4k3/8/8/8/8/8/8/4R1K1 b - - 0 1')).toBeNull()
    // Patt
    expect(mattAus('7k/5Q2/8/8/8/8/8/6K1 b - - 0 1')).toBeNull()
  })
})

/** Zu jedem Mattbild eine Stellung ohne Beiwerk. Manche Bilder überschneiden sich, dann stehen die anderen dahinter. */
const BILDER: [Thema, string, ...Thema[]][] = [
  ['backRankMate', '3R2k1/5ppp/8/8/8/8/8/6K1'],
  ['smotheredMate', '6rk/5Npp/8/8/8/8/8/6K1'],
  ['operaMate', '3Rkb2/5p2/8/6B1/8/8/8/6K1', 'backRankMate', 'pillsburysMate'],
  ['pillsburysMate', '5rk1/5p1p/5B2/8/8/8/8/K5R1'],
  ['epauletteMate', '3rkr2/8/4Q3/8/8/8/8/6K1'],
  ['arabianMate', '7k/7R/5N2/8/8/8/8/6K1', 'vukovicMate'],
  ['anastasiaMate', '5r2/4N1pk/8/8/7R/8/8/6K1'],
  ['bodenMate', '2kr4/3p4/B7/8/5B2/8/8/6K1'],
  ['doubleBishopMate', '7k/7p/8/3B4/3B4/8/8/6K1'],
  ['hookMate', '4R3/4kp2/5N2/4P3/8/8/8/6K1'],
  ['cornerMate', '7k/5N1p/8/8/8/8/8/6RK'],
  ['triangleMate', '3k4/2R1Q3/8/8/8/8/8/6K1'],
  ['swallowstailMate', '8/8/4Q3/3Pk3/3p1p2/8/8/6K1'],
  ['dovetailMate', '8/8/5Q2/3pk1P1/4p3/8/8/6K1'],
  ['morphysMate', '7k/5p1p/5B2/8/8/8/8/K5R1'],
  ['blindSwineMate', '5rk1/6RR/8/8/8/8/8/6K1'],
  ['killBoxMate', '7k/7R/6Q1/8/8/8/8/6K1'],
  ['vukovicMate', '4k3/4R3/4NK2/8/8/8/8/8'],
  ['balestraMate', '4k3/7p/2B2Qp1/1p6/1q6/8/8/6K1'],
]
const ALLE_BILDER = (Object.keys(THEMEN) as Thema[]).filter((t) => t.endsWith('Mate'))

describe('Mattbilder', () => {
  it('für jedes gibt es eine Beispielstellung', () => {
    expect(BILDER.map(([b]) => b).sort()).toEqual([...ALLE_BILDER].sort())
  })

  it.each(BILDER)('%s wird erkannt, auch gespiegelt mit Schwarz, und nicht verwechselt', (bild, brett, ...weitere) => {
    const erwartet = ALLE_BILDER.filter((b) => b === bild || weitere.includes(b))
    expect(nurEchteMattbilder(ALLE_BILDER, matt(brett))).toEqual(erwartet)
    const gespiegelt = brett.split('/').reverse().join('/').replace(/[a-z]/gi, (f) => (f === f.toLowerCase() ? f.toUpperCase() : f.toLowerCase()))
    expect(nurEchteMattbilder(ALLE_BILDER, mattAus(`${gespiegelt} w - - 0 1`))).toEqual(erwartet)
  })

  it('ein falsches Kennzeichen der Datenbank fällt weg, der Rest bleibt', () => {
    // Aufgabe srXW1: In der Datenbank steht „cornerMate“, aber der König steht auf f7.
    const m = mattAus('4R3/2r2kpp/3N1p2/5Pq1/1p6/1Pn4P/P5P1/5RK1 b - - 0 1')
    expect(m?.koenig).toBe('f7')
    expect(nurEchteMattbilder(['cornerMate', 'mateIn2', 'middlegame'], m)).toEqual(['mateIn2', 'middlegame'])
    expect(nurEchteMattbilder(['smotheredMate', 'fork'], null)).toEqual(['fork'])
  })
})

describe('Bei echten Aufgaben', async () => {
  const enden = (await ladeAlles()).filter((r) => r.themen.some((t) => t.startsWith('mateIn'))).filter((_, i) => i % 40 === 0).map((r) => {
    const spiel = new Chess(r.fen)
    for (const u of r.zuege) spiel.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] })
    return { r, spiel, m: mattAus(spiel.fen())! }
  })

  it('reichen genau die genannten Figuren zum Matt, und keine davon ist überflüssig', () => {
    expect(enden.length).toBeGreaterThan(500)
    for (const { r, spiel, m } of enden) {
      const genannt = [...m.geber, ...m.helfer]
      const nur = new Chess(spiel.fen())
      for (const f of spiel.board().flat()) if (f?.color === m.farbe && !genannt.some((g) => g.feld === f.square)) nur.remove(f.square)
      expect(nur.isCheckmate(), r.id).toBe(true)
      for (const { feld, art } of m.helfer) {
        nur.remove(feld)
        expect(nur.isCheckmate(), `${r.id} ohne ${feld}`).toBe(false)
        nur.put({ type: art, color: m.farbe }, feld)
      }
    }
  })

  it('stimmt jede Aussage über die Felder, auch mit allen anderen Figuren auf dem Brett', () => {
    for (const { r, spiel, m } of enden) {
      const greiftAn = (von: Square, nach: Square) => spiel.attackers(nach, m.farbe).includes(von)
      // Zieht der König weg, reicht eine Linie auch durch sein altes Feld. Zieht eine gefesselte Figur weg, steht er im Schach.
      const ohne = (feld: Square) => {
        const brett = new Chess(spiel.fen())
        brett.remove(feld)
        return (von: Square, nach: Square) => brett.attackers(nach, m.farbe).includes(von)
      }
      for (const h of m.helfer) {
        for (const f of [...h.deckt.map((d) => d.feld), ...h.nimmt]) expect(ohne(m.koenig)(h.feld, f), `${r.id} ${h.feld} ${f}`).toBe(true)
        for (const f of h.fesselt) expect(ohne(f.feld)(h.feld, m.koenig), `${r.id} ${h.feld} fesselt ${f.feld}`).toBe(true)
      }
      for (const g of m.geber) expect(greiftAn(g.feld, m.koenig), r.id).toBe(true)
      for (const h of m.helfer) {
        expect(h.deckt.length + h.nimmt.length + h.fesselt.length + h.verstellt.length, r.id).toBeGreaterThan(0)
        for (const f of h.deckt) expect(spiel.get(f.feld), r.id).toEqual({ type: f.art, color: m.farbe })
        for (const f of [...h.fesselt, ...h.verstellt]) expect(spiel.get(f.feld), r.id).toEqual({ type: f.art, color: spiel.turn() })
      }
      for (const t of mattRollen(m)) expect(t.text, r.id).toMatch(/^Deine? (Dame|Turm|Läufer|Springer|Bauer|König)( auf [a-h][1-8])? .+\.$/)
    }
  })
})
