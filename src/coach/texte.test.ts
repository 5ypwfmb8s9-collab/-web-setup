import { describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { ladeBuch, theorieZug } from '../eroeffnung/buch'
import { gewinnVon } from '../engine/gewinn'
import { sanDeutsch, uciVon } from '../game/notation'
import { SCHLECHT, beurteile as beurteileRoh, type Eingabe, type Zugurteil } from './einstufung'
import { erklaereFolgezug, folgezuege, merkmale, plan } from './folge'
import { analyse, leseAnalyse } from './testhilfe'
import partien from './testpartien.json'
import { analyseGegnerzug, textZumGegnerzug, textZumZug } from './texte'

function beurteile(e: Eingabe): Zugurteil {
  const u = beurteileRoh(e)
  if (!u) throw new Error('Kein Urteil')
  return u
}

function stellung(...zuege: string[]) {
  const s = new Chess()
  for (const z of zuege) s.move(z)
  return s
}

describe('Text zum eigenen Zug', () => {
  it('guter Zug: sagt, was er bewirkt, in deutscher Notation', () => {
    const fen = stellung('e4', 'e5').fen()
    const u = beurteile({ fenVorher: fen, uci: 'g1f3', vorher: analyse([30, 'g1f3', 'b8c6']), nachher: analyse([-30, 'b8c6']) })
    const t = textZumZug(fen, 'g1f3', u)
    expect(u.bewertung).toBe('bester')
    expect(t.einstieg).not.toBe('')
    expect(t.lernhinweis).toBeTruthy()
    expect(t.warum).toEqual(['Sf3 entwickelt den Springer und greift den Bauern auf e5 an.'])
    expect(t.besser).toBeNull()
  })

  it('schlechter Zug: nennt die Antwort des Gegners, das verlorene Material und den besseren Zug', () => {
    // Die Dame stellt sich ungedeckt vor den Springer c6.
    const s = stellung('e4', 'e5', 'Qf3', 'Nc6')
    const u = beurteile({
      fenVorher: s.fen(), uci: 'f3a3',
      vorher: analyse([20, 'g1e2', 'g8f6']),
      nachher: analyse([900, 'f8a3', 'b2a3']),
    })
    const t = textZumZug(s.fen(), 'f3a3', u)
    expect(u.bewertung).toBe('patzer')
    expect(t.einstieg).toBe('Ein schwerer Fehler.')
    expect(t.warum[0]).toBe('Deine Dame geht verloren: Der Läufer auf f8 schlägt sie auf a3. Dafür bekommst du nur einen Läufer.')
    expect(t.lernhinweis).toBe('Prüf vor dem Loslassen: Kann der Gegner das Feld schlagen, auf das du ziehst?')
    expect(t.besser?.san).toBe('Ne2')
    expect(t.besser?.text).toContain('Entwickelt den Springer')
  })

  it('verpasstes Matt steht an erster Stelle', () => {
    const s = stellung('e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6')
    const u = beurteile({ fenVorher: s.fen(), uci: 'h5e5', vorher: analyse(['#1', 'h5f7'], [-300, 'h5e5']), nachher: analyse([300, 'c6e5']) })
    const t = textZumZug(s.fen(), 'h5e5', u)
    expect(t.warum[0]).toBe('Du konntest sofort matt setzen. Nach Dxe5+ geht das nicht mehr.')
    expect(t.besser?.text).toBe('Setzt sofort matt.')
  })

  it('erlaubtes Matt wird mit der richtigen Zugzahl genannt', () => {
    const s = stellung('f3', 'e5')
    const u = beurteile({ fenVorher: s.fen(), uci: 'g2g4', vorher: analyse([-60, 'e2e4']), nachher: analyse(['#1', 'd8h4']) })
    expect(textZumZug(s.fen(), 'g2g4', u).warum[0]).toBe('Nach g4 setzt Dh4# matt.')
    const zwei = beurteile({ fenVorher: s.fen(), uci: 'g2g4', vorher: analyse([-60, 'e2e4']), nachher: analyse(['#2', 'b8c6']) })
    expect(textZumZug(s.fen(), 'g2g4', zwei).warum[0]).toBe('Nach g4 kann der Gegner in 2 Zügen matt setzen.')
  })

  it('Fehler des Gegners: verrät die Widerlegung nicht', () => {
    const s = stellung('e4', 'e5', 'Bc4', 'Nc6', 'Qh5')
    const u = beurteile({ fenVorher: s.fen(), uci: 'g8f6', vorher: analyse([-10, 'g7g6']), nachher: analyse(['#1', 'h5f7']) })
    const t = textZumGegnerzug(s.fen(), 'g8f6', u)
    expect(t).toContain('Patzer')
    expect(t).not.toContain('Dxf7')
  })
})

describe('Nächste Züge und Plan', () => {
  const s = stellung('e4', 'e5')
  const folge = folgezuege(s.fen(), ['g1f3', 'b8c6', 'f1b5', 'a7a6', 'b5a4', 'g8f6', 'e1g1'])
  it('beginnt bei der aktuellen Stellung und kennt jede Zwischenstellung', () => {
    expect(folge.map((f) => f.san)).toEqual(['Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O'])
    expect(folge[0].vorher).toBe(s.fen())
    expect(folge[3].vorher).toBe(folge[2].nachher)
  })
  it('erklärt einen einzelnen Zug der Folge', () => {
    expect(erklaereFolgezug(folge, 4)).toBe('Bringt den Läufer in Sicherheit.')
    expect(erklaereFolgezug(folge, 6)).toBe('Bringt den König in Sicherheit und den Turm ins Spiel.')
  })
  it('fasst die eigenen Züge zu einem Plan zusammen', () => {
    expect(plan(folge, { matt: undefined }, 'w')).toBe('Entwickle Springer und Läufer, dann bring den König mit der Rochade in Sicherheit.')
  })
  it('bei Matt ist Matt der Plan', () => {
    const m = stellung('e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6')
    expect(plan(folgezuege(m.fen(), ['h5f7']), { matt: 1 }, 'w')).toBe('Setz matt mit Dxf7#.')
  })
  it('bricht bei einem ungültigen Zug sauber ab', () => {
    expect(folgezuege(s.fen(), ['g1f3', 'a1a5'])).toHaveLength(1)
    expect(plan([], undefined, 'w')).toBe('')
  })
})

describe('Merkmale der Stellung', () => {
  it('erkennt unentwickelte Figuren', () => {
    const spiel = stellung('e4', 'e5', 'h3', 'Nf6', 'a3', 'Nc6', 'b3', 'Bc5', 'g3', 'd6')
    expect(merkmale(spiel, 'w')[0]).toBe('Vier deiner Leichtfiguren stehen noch auf der Grundreihe.')
  })
})

/** Echte Partien mit Zahlen von Stockfish 19, siehe testpartien.json. */
describe('Coach an echten Partien', async () => {
  await ladeBuch()
  const zuege = partien.flatMap(({ name, zuege, werte }) => {
    const spiel = new Chess()
    return zuege.split(' ').map((uci, i) => {
      const vorzug = spiel.history({ verbose: true }).at(-1)
      const fen = spiel.fen()
      const zug = spiel.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
      const davor = leseAnalyse(werte[i - 1])?.varianten[0]
      const urteil = beurteile({
        fenVorher: fen, uci, vorher: leseAnalyse(werte[i])!, nachher: leseAnalyse(werte[i + 1]), vorzug,
        theorie: theorieZug(fen, zug.after), gewinnDavor: davor ? 100 - gewinnVon(davor) : undefined,
      })
      return { name, nr: Math.floor(i / 2) + 1, fen, uci, zug, vorzug, urteil, text: textZumZug(fen, uci, urteil, { vorzug, niveau: 'einfach' }) }
    })
  })
  const finde = (name: string, nr: number, farbe: 'w' | 'b' = 'w') => zuege.find((z) => z.name === name && z.nr === nr && z.zug.color === farbe)!

  it('Morphys Opernpartie: Springer- und Damenopfer sind brillant, das Matt ist der beste Zug', () => {
    expect(finde('oper', 10).urteil.bewertung).toBe('brillant')
    expect(finde('oper', 16).urteil.bewertung).toBe('brillant')
    expect(finde('oper', 16).text.warum[0]).toContain('bietet die Dame auf b8 als Opfer an')
    expect(finde('oper', 17).urteil.bewertung).toBe('bester')
    expect(finde('oper', 17).text.einstieg).toBe('Partie gewonnen!')
    expect(zuege.filter((z) => z.name === 'oper' && z.urteil.bewertung === 'brillant')).toHaveLength(2)
  })

  it('Seekadettenmatt: belegt, warum die Dame nicht genommen werden darf', () => {
    const z = finde('legal', 5)
    expect(z.urteil.bewertung).toBe('brillant')
    expect(z.text.warum.join(' ')).toContain('Die Dame auf d1 darf der Gegner nicht nehmen: Dann setzt du in 2 Zügen matt, zuerst mit Lxf7+.')
  })

  it('die Eröffnung bekommt Theoriezüge mit Namen, aber nur solange sie im Buch steht', () => {
    expect(finde('oper', 2, 'b').urteil).toMatchObject({ bewertung: 'theorie', theorie: 'Philidor-Verteidigung' })
    expect(finde('oper', 12).urteil.bewertung).not.toBe('theorie')
  })

  it('ein bekannter, aber gewagter Zug bekommt den Einwand gleich dazu', () => {
    const s = stellung('e4', 'e5')
    const u = beurteile({ fenVorher: s.fen(), uci: 'd1h5', vorher: analyse([30, 'g1f3', 'b8c6']), nachher: analyse([45, 'b8c6']), theorie: 'Königsbauernspiel, Früher Damenausfall' })
    expect(u.bewertung).toBe('theorie')
    expect(textZumZug(s.fen(), 'd1h5', u).warum.join(' ')).toContain('Bekannt ist aber nicht immer am besten. Die Dame kommt früh heraus')
  })

  it('jeder Zug bekommt eine vollständige Rückmeldung ohne Lücken im Satz', () => {
    expect(zuege.length).toBeGreaterThan(120)
    for (const { urteil, text, zug, name, nr } of zuege) {
      const wo = `${name} ${nr} ${sanDeutsch(zug.san)}`
      const alles = [text.einstieg, ...text.warum, text.besser?.text, text.lernhinweis].filter((x) => x !== undefined && x !== '').join(' ')
      expect(alles, wo).not.toMatch(/undefined|null|NaN|\[object| {2}|\.\.|\s[.,:]/)
      expect(text.warum.length, wo).toBeGreaterThan(0)
      expect(text.warum.length, wo).toBeLessThanOrEqual(3)
      expect(text.lernhinweis, wo).toBeTruthy()
      for (const satz of [text.einstieg, ...text.warum]) expect(satz, wo).toMatch(/[.!?]$/)
      // Bei jedem schwachen Zug steht ein besserer dabei, und zwar ein anderer.
      if (SCHLECHT.includes(urteil.bewertung)) expect(text.besser && text.besser.uci !== uciVon(zug), wo).toBe(true)
    }
  })

  it('nennt in den Gründen nur Figuren, die wirklich auf diesen Feldern stehen', () => {
    const typ = { Dame: 'q', Turm: 'r', Läufer: 'b', Springer: 'n', Bauern: 'p', König: 'k' } as const
    let geprueft = 0
    for (const { fen, urteil, zug, text, name, nr } of zuege) {
      // Alle Stellungen, von denen der Text handeln kann: davor, danach und beide Fortsetzungen.
      const bretter = [fen, zug.after, ...folgezuege(zug.after, urteil.folge).map((f) => f.nachher), ...folgezuege(fen, urteil.besteFolge).map((f) => f.nachher)].map((f) => new Chess(f))
      for (const [ganz, figur, feld] of [...text.warum, text.besser?.text ?? ''].join(' ').matchAll(/(Dame|Turm|Läufer|Springer|Bauern|König) auf ([a-h][1-8])/g)) {
        geprueft++
        expect(bretter.some((b) => b.get(feld as 'a1')?.type === typ[figur as keyof typeof typ]), `${name} ${nr} ${sanDeutsch(zug.san)}: ${ganz}`).toBe(true)
      }
    }
    expect(geprueft).toBeGreaterThan(60)
  })
})

describe('Analyse der Gegnerzüge', () => {
  it('zeigt nach der Partie, wie man den Fehler ausnutzt und was besser gewesen wäre', () => {
    const s = stellung('e4', 'e5', 'Bc4', 'Nc6', 'Qh5')
    const u = beurteile({ fenVorher: s.fen(), uci: 'g8f6', vorher: analyse([-10, 'g7g6', 'h5f3']), nachher: analyse(['#1', 'h5f7']) })
    const a = analyseGegnerzug(s.fen(), 'g8f6', u)
    expect(a.chance?.san).toBe('Qxf7#')
    expect(a.besser?.san).toBe('g6')
    expect(a.besser?.text).toContain('deine Dame')
  })
})

describe('Sprache nach Spielstärke', () => {
  const s = stellung('e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'd6', 'Nc3')
  const eingabe = { fenVorher: s.fen(), uci: 'c8g4', vorher: analyse([-30, 'c8g4', 'h2h3'], [-40, 'g8f6']), nachher: analyse([30, 'h2h3']) }
  it('Anfänger bekommen Fachwörter erklärt, stärkere Spieler nicht', () => {
    const u = beurteile(eingabe)
    const einfach = textZumZug(s.fen(), 'c8g4', u, { niveau: 'einfach' }).warum.join(' ')
    const mittel = textZumZug(s.fen(), 'c8g4', u, { niveau: 'mittel' }).warum.join(' ')
    expect(mittel).toContain('fesselt')
    expect(einfach).toContain('Gefesselt heißt')
    expect(mittel).not.toContain('Gefesselt heißt')
  })
})
