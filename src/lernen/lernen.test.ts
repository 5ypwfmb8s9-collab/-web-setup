import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { aussenposten, laeuferUrteile, offeneDiagonalen, schwacheFelder, zentrumsKontrolle } from './felder'
import partien from '../coach/testpartien.json'
import { spieleUci } from '../game/notation'
import { erzeugeLernfrage } from './frage'
import { FARBEN, markierungen } from './markierungen'

describe('Felder-Ansicht', () => {
  it('erkennt in der Startstellung keine Außenposten und keine schwachen Felder', () => {
    const spiel = new Chess()
    expect(aussenposten(spiel)).toEqual([])
    expect(schwacheFelder(spiel, 'b', true)).toEqual([])
  })

  it('erkennt einen Springer auf e5, den d4 stützt und kein schwarzer Bauer angreift', () => {
    const spiel = new Chess('4k3/8/8/4N3/3P4/8/PPP2PPP/4K3 w - - 0 1')
    expect(aussenposten(spiel)).toEqual([{ feld: 'e5', farbe: 'w' }])
  })

  it('findet offene Diagonalen eines Läufers', () => {
    const spiel = new Chess('4k3/8/8/8/8/8/8/2B1K3 w - - 0 1')
    const felder = offeneDiagonalen(spiel)
    expect(felder).toContain('d2')
    expect(felder).toContain('h6')
  })

  it('schreibt Läufern ein Urteil mit Begründung zu', () => {
    const spiel = new Chess('4k3/8/8/8/8/8/PPPPPPPP/2B1K3 w - - 0 1')
    const urteil = laeuferUrteile(spiel)
    expect(urteil[0].feld).toBe('c1')
    expect(urteil[0].text).toContain('c1')
  })

  it('zählt die Zentrumskontrolle beider Seiten', () => {
    const spiel = new Chess('4k3/8/8/8/8/8/8/4K2R w - - 0 1')
    const e5 = zentrumsKontrolle(spiel).find((z) => z.feld === 'e5')
    expect(e5?.weiss).toBe(0)
  })
})

describe('Lernfrage', () => {
  it('findet eine bedrohte Figur und nennt Angreifer und Deckung richtig', () => {
    // Der schwarze Läufer auf b7 greift den ungedeckten Turm auf h1 an.
    const frage = erzeugeLernfrage(new Chess('4k3/pb6/8/8/8/8/P2P4/4K2R w - - 0 1'))!
    expect(frage.art).toBe('gefahr')
    expect(frage.optionen[frage.richtig]).toBe('Turm h1')
    expect(frage.erklaerung).toBe('Auf h1 steht dein Turm. Der Läufer auf b7 greift ihn an. Keine deiner Figuren deckt ihn.')
  })

  it('findet eine Figur, die man gewinnen kann', () => {
    const frage = erzeugeLernfrage(new Chess('r3k3/p6p/8/3n4/8/8/P7/3RK3 w - - 0 1'))!
    expect(frage.art).toBe('beute')
    expect(frage.optionen[frage.richtig]).toBe('Springer d5')
    expect(frage.erklaerung).toContain('Mit Txd5')
  })

  it('stellt in ruhigen Stellungen verschiedene Fragen und bleibt je Stellung gleich', () => {
    const arten = new Set<string>()
    for (const fen of ['rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 'rnbqkb1r/ppp1pppp/5n2/3p4/3P4/5N2/PPP1PPPP/RNBQKB1R w KQkq - 2 3', 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/2N2N2/PPPP1PPP/R1BQKB1R b KQkq - 3 3', 'rnbqkb1r/pp2pppp/2p2n2/3p4/2PP4/2N5/PP2PPPP/R1BQKBNR w KQkq - 2 4', 'rnbqkb1r/ppp1pp1p/5np1/3p4/3P1B2/4PN2/PPP2PPP/RN1QKB1R b KQkq - 0 4']) {
      const f = erzeugeLernfrage(new Chess(fen))!
      expect(erzeugeLernfrage(new Chess(fen))).toEqual(f)
      arten.add(f.art)
    }
    expect(arten.size).toBeGreaterThanOrEqual(2)
  })

  it('jede Frage hat drei verschiedene Antworten, und die richtige stimmt (300 Zufallsstellungen)', () => {
    const spiel = new Chess()
    let n = 11
    for (let i = 0; i < 300; i++) {
      const zuege = spiel.moves()
      n = (n * 16807) % 2147483647
      if (zuege.length === 0 || spiel.isGameOver() || i % 60 === 59) { spiel.reset(); continue }
      spiel.move(zuege[n % zuege.length])
      const f = erzeugeLernfrage(spiel)
      if (!f) { expect(spiel.isGameOver()).toBe(true); continue }
      expect(new Set(f.optionen).size, spiel.fen()).toBe(3)
      expect(f.tipps).toHaveLength(3)
      const antwort = f.optionen[f.richtig]
      expect(antwort, spiel.fen()).toBeDefined()
      if (f.art === 'schach') expect(Number(antwort)).toBe(new Set(spiel.moves().filter((z) => /[+#]$/.test(z))).size)
      if (f.art === 'gefahr' || f.art === 'beute') {
        const feld = antwort.slice(-2) as 'a1'
        const ich = spiel.turn()
        expect(spiel.get(feld)?.color).toBe(f.art === 'gefahr' ? ich : ich === 'w' ? 'b' : 'w')
        expect(spiel.attackers(feld, f.art === 'gefahr' ? (ich === 'w' ? 'b' : 'w') : ich).length).toBeGreaterThan(0)
      }
    }
  })
})

describe('Strategische Lernfragen', () => {
  /** Freibauern und Außenposten sind in den Testpartien selten, deshalb kommen diese Stellungen dazu. */
  const weitere = ['r2q1rk1/pp3ppp/2np1n2/4p3/4P3/2NP4/PPP2PPP/R2Q1RK1 w - - 0 13', '8/pp3kp1/8/3P4/8/5P2/PP4K1/8 w - - 0 1', '8/5pk1/p5p1/2p5/8/1P4P1/P4PK1/8 b - - 0 34', '4r1k1/5ppp/8/1P6/8/6P1/5P1P/4R1K1 w - - 0 31']
    .map((fen) => ({ wo: fen, spiel: new Chess(fen), frage: erzeugeLernfrage(new Chess(fen))! }))
  /** Alle Fragen aus echten Partien. */
  const ausPartien = partien.flatMap(({ name, zuege }) => {
    const spiel = new Chess()
    return zuege.split(' ').flatMap((uci, i) => {
      const [fen, frage] = [spiel.fen(), erzeugeLernfrage(spiel)]
      spieleUci(spiel, uci)
      return frage ? [{ wo: `${name} ${i}: ${fen}`, spiel: new Chess(fen), frage }] : []
    })
  })
  const zu = (art: string) => [...ausPartien, ...weitere].filter((f) => f.frage.art === art)
  const bauern = (spiel: Chess, farbe: string) => spiel.board().flat().flatMap((f) => (f?.type === 'p' && f.color === farbe ? [f.square as string] : []))
  /** Reihe aus Sicht der Seite: 1 ist die eigene Grundreihe. */
  const reihe = (feld: string, farbe: string) => (farbe === 'w' ? Number(feld[1]) : 9 - Number(feld[1]))
  const nebenan = (a: string, b: string) => Math.abs(a.charCodeAt(0) - b.charCodeAt(0)) === 1

  it('kommen wirklich vor', () => {
    for (const art of ['linie', 'schwach', 'freibauer', 'aussenposten']) expect(zu(art).length, art).toBeGreaterThan(0)
  })

  it('offene Linie: Auf der richtigen steht kein Bauer, auf den anderen ein eigener', () => {
    for (const { wo, spiel, frage } of zu('linie')) {
      const ich = spiel.turn()
      const alle = [...bauern(spiel, 'w'), ...bauern(spiel, 'b')]
      frage.optionen.forEach((o, i) => (i === frage.richtig
        ? expect(alle.some((b) => b[0] === o[0]), wo).toBe(false)
        : expect(bauern(spiel, ich).some((b) => b[0] === o[0]), wo).toBe(true)))
    }
  })

  it('schwacher Bauer: Kein anderer Bauer kann den richtigen noch decken, die anderen schon', () => {
    for (const { wo, spiel, frage } of zu('schwach')) {
      const er = spiel.turn() === 'w' ? 'b' : 'w'
      const seine = bauern(spiel, er)
      const deckbar = (b: string) => seine.some((x) => nebenan(x, b) && reihe(x, er) <= reihe(b, er))
      frage.optionen.forEach((o, i) => {
        const feld = o.slice(-2)
        expect(seine, wo).toContain(feld)
        if (i === frage.richtig) expect(deckbar(feld), wo).toBe(false)
      })
    }
  })

  it('Freibauer: Vor dem richtigen steht auf drei Linien kein gegnerischer Bauer, vor den anderen schon', () => {
    for (const { wo, spiel, frage } of zu('freibauer')) {
      const ich = spiel.turn()
      const seine = bauern(spiel, ich === 'w' ? 'b' : 'w')
      const aufgehalten = (b: string) => seine.some((x) => (x[0] === b[0] || nebenan(x, b)) && reihe(x, ich) > reihe(b, ich))
      frage.optionen.forEach((o, i) => expect(aufgehalten(o.slice(-2)), wo).toBe(i !== frage.richtig))
    }
  })

  it('Außenposten: Das richtige Feld deckt ein Bauer, und kein gegnerischer kann es je angreifen', () => {
    for (const { wo, spiel, frage } of zu('aussenposten')) {
      const ich = spiel.turn()
      const seine = bauern(spiel, ich === 'w' ? 'b' : 'w')
      const angreifbar = (f: string) => seine.some((x) => nebenan(x, f) && reihe(x, ich) > reihe(f, ich))
      frage.optionen.forEach((f, i) => {
        expect(spiel.get(f as 'a1'), wo).toBeUndefined()
        expect(angreifbar(f), wo).toBe(i !== frage.richtig)
      })
      const feld = frage.optionen[frage.richtig]
      expect(spiel.attackers(feld as 'a1', ich).some((a) => spiel.get(a)?.type === 'p'), wo).toBe(true)
    }
  })
})

describe('Markierungen der Felder-Ansicht', () => {
  it('färbt aus Sicht des Spielers: eigene Schwächen rot, die des Gegners grün', () => {
    const spiel = new Chess('4k3/pp3ppp/4p3/8/8/4P3/PP3PPP/4K3 w - - 0 1')
    const weiss = markierungen(spiel, new Set(['schwachDunkel']), 'w')
    const schwarz = markierungen(spiel, new Set(['schwachDunkel']), 'b')
    // d6 kann kein schwarzer Bauer mehr decken.
    expect(weiss.get('d6')).toEqual({ art: 'schwachDunkel', farbe: FARBEN.gut })
    expect(schwarz.get('d6')).toEqual({ art: 'schwachDunkel', farbe: FARBEN.schlecht })
  })
  it('ohne Auswahl bleibt das Brett unmarkiert', () => {
    expect(markierungen(new Chess(), new Set(), 'w').size).toBe(0)
  })
})
