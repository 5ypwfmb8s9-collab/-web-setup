import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import type { Aktivitaet } from '../fortschritt/statistik'
import { spieleUci } from '../game/notation'
import type { Aufbauaufgabe, Zugwert } from './aufgabe'
import { beteiligte, gesucht, laesstSichAbwehren, loesungen, probe, rolle } from './aufgabe'
import { EINHEIT, einfachere, koennensstand, naechsteUebung, offenePaare, stufeFuer } from './auswahl'
import { abwehrzuege, amZugWaere, mattplaene, type Paar } from './bild'
import { abgewehrt, gegnerdrohung, luecke, warumNichtDort } from './denkfolge'
import { beitraege, liegtZwischen } from './entstehung'
import { hauptgrund, merkmale } from './merkmale'
import { vorherText } from './rueckblick'
import { ablauf, beurteileZug, erkannt, mattfolge, zugfrage, zugtipps } from './uebung'
import { warumScheitert, wirkungen } from './wirkung'

const zug = (fen: string, uci: string) => spieleUci(new Chess(fen), uci)!

/** Schwarz ist am Zug, und Weiß droht das Matt aus dem jeweiligen Bild. */
const BILDER: Record<Paar, { fen: string; mattfeld: string; geber: string; helfer: string }> = {
  dl: { fen: 'r4rk1/pppn1ppp/4p3/8/8/3Q4/PPB2PPP/R4RK1 b - - 0 1', mattfeld: 'h7', geber: 'd3', helfer: 'c2' },
  dt: { fen: 'k7/p3R3/8/8/1Q6/8/5PPP/6K1 b - - 0 1', mattfeld: 'b7', geber: 'b4', helfer: 'e7' },
  ds: { fen: '5rk1/5ppp/8/5N2/8/6Q1/5PPP/6K1 b - - 0 1', mattfeld: 'g7', geber: 'g3', helfer: 'f5' },
  db: { fen: '5rk1/5p1p/5P1Q/8/8/8/6PP/6K1 b - - 0 1', mattfeld: 'g7', geber: 'h6', helfer: 'f6' },
  tl: { fen: '6k1/5p1p/5B2/8/8/8/5PPP/4R1K1 b - - 0 1', mattfeld: 'e8', geber: 'e1', helfer: 'f6' },
  ts: { fen: '7k/R7/5N2/8/8/8/5PPP/6K1 b - - 0 1', mattfeld: 'h7', geber: 'a7', helfer: 'f6' },
}

describe('Die sechs Aufbauten', () => {
  it.each(Object.entries(BILDER))('%s wird an der Stellung erkannt', (paar, b) => {
    const [plan] = mattplaene(b.fen, 'w')
    expect(plan).toMatchObject({ paar, mattfeld: b.mattfeld, geber: { feld: b.geber }, helfer: { feld: b.helfer } })
    expect(zug(amZugWaere(b.fen, 'w')!.fen(), b.geber + b.mattfeld).san).toMatch(/#$/)
  })

  it('erkennt nichts, solange die Figuren nur so aussehen', () => {
    // Der Springer auf f6 deckt h7: Dame und Läufer stehen richtig, aber es ist kein Matt.
    expect(mattplaene('r4rk1/ppp2ppp/4pn2/8/8/3Q4/PPB2PPP/R4RK1 b - - 0 1', 'w')).toEqual([])
    // Der König steht im Schach. Dann ist kein stiller Zug vorstellbar.
    expect(amZugWaere('6k1/5ppp/8/8/8/8/8/4K2r w - - 0 1', 'b')).toBeNull()
  })

  it('findet jede Abwehr und benennt ihren Grund', () => {
    const { fen } = BILDER.ds
    const alle = abwehrzuege(fen, mattplaene(fen, 'w')[0])
    const art = (uci: string) => alle.find((a) => a.zug.from + a.zug.to === uci)?.art
    expect(art('g7g6')).toBe('sperren')
    expect(art('g8h8')).toBeUndefined()
    // Alles andere lässt das Matt zu.
    for (const z of new Chess(fen).moves({ verbose: true })) {
      const matt = new Chess(z.after).moves().some((san) => san.endsWith('#'))
      expect(alle.some((a) => a.zug.lan === z.lan), z.san).toBe(!matt)
    }
  })

  it('unterscheidet eine Drohung vom erzwungenen Matt', () => {
    // Läufer und Dame stehen vor dem König. Schwarz hat nur noch Bauernzüge, und keiner hilft.
    const erzwungen = '6k1/p4p1p/5BpQ/8/8/8/8/6K1 b - - 0 1'
    const [matt] = mattplaene(erzwungen, 'w')
    expect(matt).toMatchObject({ mattfeld: 'g7', paar: 'dl' })
    expect(abwehrzuege(erzwungen, matt)).toEqual([])
    expect(laesstSichAbwehren(erzwungen, matt)).toBe(false)
    // Steht die Dame von Schwarz auf f8, deckt sie das Mattfeld: Dann droht gar nichts. Von a3 aus kommt sie noch rechtzeitig.
    expect(mattplaene('5qk1/p4p1p/5BpQ/8/8/8/8/6K1 b - - 0 1', 'w')).toEqual([])
    const noch = '6k1/p4p1p/5BpQ/8/8/q7/8/6K1 b - - 0 1'
    const [droht] = mattplaene(noch, 'w')
    expect(droht.mattfeld).toBe('g7')
    expect(abwehrzuege(noch, droht).map((a) => a.zug.lan)).toContain('a3f8')
    expect(laesstSichAbwehren(noch, droht)).toBe(true)
  })
})

describe('Was ein Zug verändert', () => {
  it('nennt zuerst die Mattdrohung und was vorher fehlte', () => {
    const z = zug('5rk1/5ppp/8/8/8/4N1Q1/5PPP/6K1 w - - 0 1', 'e3f5')
    const [erste] = wirkungen(z)
    expect(erste).toMatchObject({ art: 'drohung', text: 'Jetzt drohst du auf g7 matt.', vorher: 'Vorher drohte noch kein Matt.' })
    const plan = mattplaene(z.after, 'w')[0]
    expect(vorherText(z.before, 'e3', 'f5', 'n', plan)).toBe('Von e3 deckte dein Springer g7 noch nicht.')
  })

  it('nennt das spätere Mattfeld, sobald die Figur darauf zielt, aber nur, wenn man es verraten darf', () => {
    // Echte Partie: Schwarz rochiert gleich, dann setzt die Dame auf g7 matt, gedeckt vom Läufer.
    const z = zug('r2qk2r/1p2nppp/2p1p3/p7/PbBP1B2/4PQ1P/5PP1/1R1R2K1 w kq - 4 16', 'f3g4')
    expect(wirkungen(z, undefined, 'g7')[0]).toMatchObject({ art: 'mattfeld', text: 'Deine Dame zielt jetzt auf g7. Dort willst du mattsetzen.', felder: ['g7'] })
    expect(wirkungen(z).some((w) => w.art === 'mattfeld')).toBe(false)
    // Von f3 zielt die Dame nicht auf g7, also ändert ein Zug nach e4 daran nichts.
    expect(wirkungen(zug(z.before, 'f3e4'), undefined, 'g7').some((w) => w.art === 'mattfeld')).toBe(false)
  })

  it('erkennt, wenn ein Zug einer anderen Figur den Weg frei macht', () => {
    // Der Springer auf e4 versperrt dem Läufer auf b1 die Diagonale nach h7.
    const z = zug('r4rk1/pppn1ppp/4p3/8/4N3/3Q4/PP3PPP/RB3RK1 w - - 0 1', 'e4g3')
    const plan = mattplaene(z.after, 'w')[0]
    expect(plan.paar).toBe('dl')
    expect(vorherText(z.before, 'e4', 'g3', 'n', plan)).toBe('Auf e4 stand dein Springer noch im Weg.')
  })

  it('findet die Züge, die eine Figur an ihren Platz gebracht haben', () => {
    const spiel = new Chess()
    const zuege = ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6'].map((san) => spiel.move(san))
    expect(beitraege(zuege, 4, { mattfeld: 'f7', figuren: ['h5', 'c4'] })).toEqual([4, 2])
    expect(liegtZwischen('d5', 'c4', 'f7')).toBe(true)
    expect(liegtZwischen('d4', 'c4', 'f7')).toBe(false)
  })
})

describe('Warum es nicht geht', () => {
  it('zeigt die konkrete Antwort des Gegners', () => {
    const fen = 'r4rk1/pppn1ppp/5n2/8/8/3Q4/PPB2PPP/R4RK1 w - - 0 1'
    const z = zug(fen, 'd3h7')
    expect(warumScheitert(z, ['f6h7'], 'Schwarz').text).toBe('Schwarz schlägt dort einfach deine Dame.')
    expect(warumNichtDort(fen, 'h7', 'w')).toContain('f6')
    expect(warumNichtDort(fen, 'a3', 'w')).toBe('Such ein Feld näher am König.')
  })

  it('nennt die Drohung des Gegners', () => {
    const fen = '6k1/5ppp/8/8/8/8/5PPP/3r2K1 b - - 0 1'
    expect(gegnerdrohung('3r2k1/5ppp/8/8/8/8/5PPP/6K1 w - - 0 1', 'w', ['d8d1'])?.text).toBe('Schwarz droht matt auf d1.')
    expect(gegnerdrohung(fen, 'w', [])).toBeNull()
  })

  it('nennt nur eine Drohung, wenn der Zug wirklich etwas angreift', () => {
    // Der Bauer greift den Springer an, der König geht nur einen Schritt zur Seite.
    expect(gegnerdrohung('2rr2k1/4qppp/4p3/p6N/1p1P2n1/4PQ2/PP1B1nPP/R4RK1 b - - 1 23', 'b', ['h2h3'])).toMatchObject({ art: 'zug', felder: ['g4'], text: 'Weiß will deinen Springer auf g4 angreifen: Bauer nach h3.' })
    expect(gegnerdrohung('r4rk1/1p2q1pp/p2p4/4pp2/1QN2n2/1P5P/1PP2PP1/R4RK1 b - - 3 21', 'b', ['g1h2'])).toMatchObject({ art: 'ruhig', kurz: 'Nichts Direktes' })
    expect(gegnerdrohung('r2q2k1/ppp2p1p/6p1/6PP/4r3/2Q5/PPP5/R1B2K1R w - - 1 20', 'w', ['d8d1'])?.text).toBe('Schwarz droht ein Schach: Dame nach d1.')
  })

  it('hält nur für abgewehrt, was der Gegner danach nicht mehr spielt', () => {
    const fen = '3r2k1/5ppp/8/8/8/8/5PPP/6K1 w - - 0 1'
    expect(abgewehrt(fen, 'w', ['d8d1'], ['g7g6'])?.art).toBe('matt')
    expect(abgewehrt(fen, 'w', ['d8d1'], ['d8d1'])).toBeNull()
    expect(abgewehrt(fen, 'w', ['d8d1'])).toBeNull()
    expect(abgewehrt(fen, 'w', [], ['g7g6'])).toBeNull()
  })

  it('sagt, was zum Matt noch fehlt', () => {
    const fen = 'r4rk1/ppp2ppp/4pn2/8/8/3Q4/PPB2PPP/R4RK1 b - - 0 1'
    const plan = mattplaene(BILDER.dl.fen, 'w')[0]
    const weiter = [zug(amZugWaere(fen, 'w')!.fen(), 'd3e4')]
    expect(luecke(fen, 'w', plan, weiter)).toMatchObject({ art: 'verteidiger', felder: ['f6'] })
  })
})

// ---------- Urteile ----------

const FEN = '5rk1/5ppp/8/8/8/4N1Q1/5PPP/6K1 w - - 0 1'
const ZUEGE: Zugwert[] = [
  { uci: 'e3f5', gewinn: 90, folge: ['g7g6'] },
  { uci: 'g3e5', gewinn: 87, folge: ['f8e8'] },
  { uci: 'g3g7', gewinn: 3, folge: ['g8g7'] },
]
const AUFGABE: Aufbauaufgabe = { id: 'x', art: 'zug', paar: 'ds', schwere: 1, klar: true, start: FEN, vorher: [], droht: [], zuege: ZUEGE }

describe('Urteil über einen Zug', () => {
  const urteil = (uci: string, frisch: Zugwert | null = null) => beurteileZug(AUFGABE, FEN, ZUEGE, zug(FEN, uci), frisch, 'Schwarz')

  it('trennt Aufbau, anderen guten Zug und Fehler', () => {
    expect(urteil('e3f5').wert).toBe('richtig')
    expect(urteil('g3e5')).toMatchObject({ wert: 'gut', text: 'Guter Zug. Es gibt hier auch einen schnelleren Aufbau.' })
    expect(urteil('g3g7')).toMatchObject({ wert: 'falsch', text: 'Schwarz schlägt dort einfach deine Dame.' })
    expect(loesungen(FEN, ZUEGE).map((l) => l.wert.uci)).toEqual(['e3f5'])
    expect(probe(ZUEGE, FEN, ZUEGE[1])).toBe('gut')
  })

  it('bestraft nichts, was nicht geprüft werden konnte', () => {
    expect(urteil('h2h3')).toMatchObject({ wert: 'gut' })
    expect(urteil('h2h3', { uci: 'h2h3', gewinn: 60, folge: ['f8e8'] })).toMatchObject({ wert: 'falsch' })
  })

  it('misst Figur, Feld und Zeitpunkt getrennt', () => {
    expect(erkannt(AUFGABE, FEN, zug(FEN, 'e3f5'), true)).toEqual({ figur: true, feld: true, zeit: true })
    expect(erkannt(AUFGABE, FEN, zug(FEN, 'e3g4'), false)).toMatchObject({ figur: true, feld: false })
    expect(erkannt(AUFGABE, FEN, zug(FEN, 'h2h3'), false)).toEqual({ figur: false, zeit: false })
  })

  it('sagt, wenn eine eigene Figur nur im Weg steht', () => {
    // Turm und Springer stehen richtig. Der andere Springer besetzt das Mattfeld h7 selbst.
    const fen = 'r6k/p1R4N/1p1p1Np1/8/2PP1n2/8/PP3P2/2K5 w - - 4 30'
    const zuege: Zugwert[] = [{ uci: 'h7g5', gewinn: 90, folge: ['a8c8'] }]
    const [l] = loesungen(fen, zuege)
    expect(l.plan).toMatchObject({ paar: 'ts', mattfeld: 'h7' })
    expect(rolle(l)).toBe('weg')
    expect(beitraege([l.zug], 0, beteiligte(l.plan))).toEqual([0])
    expect(zugtipps({ ...AUFGABE, start: fen, zuege }, fen, zuege).map((t) => t.text)).toEqual([
      'Was steht deinen eigenen Figuren im Weg?', 'Dein Springer auf h7 steht im Weg.', 'Dein Springer gehört nach g5. Dann droht Matt auf h7.',
    ])
    expect(zugfrage('feld', 1, false, l, fen, 0, 'heranholen')).toBe('Mach den Weg für deine Figuren frei.')
    // Der Springer in der Hauptstellung kommt dagegen selbst dazu.
    expect(rolle(loesungen(FEN, ZUEGE)[0])).toBe('dazu')
  })

  it('verlangt ein Schach, wenn das Matt sofort geht', () => {
    // Beide Türme könnten Schach geben. Nur der eine setzt matt, sobald der König ausgewichen ist.
    const fen = '6k1/5ppp/8/8/8/8/1R3PPP/R5K1 w - - 0 1'
    const zuege: Zugwert[] = [{ uci: 'a1a8', gewinn: 100, folge: [] }, { uci: 'b2b8', gewinn: 100, folge: [] }]
    const a: Aufbauaufgabe = { ...AUFGABE, art: 'sofort', paar: null, start: fen, zuege }
    expect(gesucht(a, fen, zuege)).toEqual([])
    expect(mattfolge(fen)[0].san).toMatch(/#$/)
    const tipps = zugtipps(a, fen, zuege)
    expect(tipps[0].text).toBe('Such ein Schach, nach dem der König kaum noch wegkommt.')
    expect(tipps[2].zug).toEqual({ von: mattfolge(fen)[0].from, nach: mattfolge(fen)[0].to })
    const wertung = (uci: string, gewinn: number) => beurteileZug(a, fen, zuege, zug(fen, uci), { uci, gewinn, folge: ['h7h6'] }, 'Schwarz')
    expect(wertung('a1a8', 100)).toMatchObject({ wert: 'richtig', text: 'Jetzt ist das Matt nicht mehr zu verhindern.' })
    expect(wertung('b2b7', 100)).toMatchObject({ wert: 'gut', text: 'Guter Zug. Es geht aber schneller: mit einem Schach.' })
    // Alle fünf Merkmale haben einen Befund, und keiner redet von fehlenden Helfern.
    const befunde = merkmale(fen, 'w', zuege, [])
    expect(befunde.map((b) => b.merkmal)).toEqual(['zeit', 'koenig', 'ziel', 'tempo', 'abwehr'])
    expect(hauptgrund(befunde, true).dafuer).toBe(true)
  })

  it('lobt beim Warten nur eine Abwehr, die wirklich etwas abwehrt', () => {
    const fen = '3r2k1/5ppp/8/8/8/6Q1/5PPP/6K1 w - - 0 1'
    const zuege: Zugwert[] = [{ uci: 'h2h3', gewinn: 60, folge: ['d8d1'] }, { uci: 'g3f3', gewinn: 60, folge: ['h7h6'] }]
    const a: Aufbauaufgabe = { ...AUFGABE, art: 'anders', paar: null, start: fen, droht: ['d8d1'], zuege }
    const wertung = (uci: string) => beurteileZug(a, fen, zuege, zug(fen, uci), null, 'Schwarz')
    expect(wertung('g3f3')).toMatchObject({ wert: 'richtig', text: 'Gut erkannt. Du musstest zuerst deinen König schützen.' })
    expect(wertung('h2h3')).toMatchObject({ wert: 'richtig', text: 'Gut erkannt. Der Angriff wäre zu früh gekommen.' })
  })

  it('nennt nur den wichtigsten Grund', () => {
    const dafuer = hauptgrund(merkmale(FEN, 'w', ZUEGE, []), true)
    expect(dafuer.dafuer).toBe(true)
    const dagegen = hauptgrund(merkmale('3r2k1/5ppp/8/8/8/6Q1/5PPP/6K1 w - - 0 1', 'w', [{ uci: 'h2h3', gewinn: 60, folge: [] }, { uci: 'g3b8', gewinn: 30, folge: ['d8b8'] }], ['d8d1']), false)
    expect(dagegen).toMatchObject({ merkmal: 'zeit', text: 'Schwarz droht matt auf d1.' })
  })
})

// ---------- Auswahl ----------

const stellung = (n: number, art: Aufbauaufgabe['art'], paar: Paar | null): Aufbauaufgabe => ({ ...AUFGABE, id: `${art}${paar ?? ''}${n}`, art, paar, schwere: n % 7, ...(art === 'reihe' && { zuege: [{ ...ZUEGE[0], danach: ZUEGE }] }) })
const VORRAT: Aufbauaufgabe[] = [
  ...(['dl', 'dt', 'ds', 'db', 'tl', 'ts'] as const).flatMap((p) => Array.from({ length: 30 }, (_, n) => [stellung(n, 'zug', p), stellung(n, 'reihe', p)]).flat()),
  ...Array.from({ length: 30 }, (_, n) => [stellung(n, 'anders', null), stellung(n, 'sofort', null)]).flat(),
]

/** Übt `n` Stellungen und löst jede nach Vorgabe. */
function uebe(n: number, gelingt: (i: number) => boolean, vorher: Aktivitaet[] = []) {
  const verlauf = [...vorher]
  const wahl = []
  for (let i = 0; i < n; i++) {
    const u = naechsteUebung(VORRAT, verlauf)!
    const a = VORRAT.find((x) => x.id === u.id)!
    wahl.push({ ...u, paar: a.paar, stellung: a.art })
    const richtig = gelingt(i)
    verlauf.push({ typ: 'aufbau', zeit: new Date(2026, 0, 1, 0, i).toISOString(), thema: a.paar ?? 'ohne', raetselId: a.id, richtig, ...(u.art === 'lohnt' && { zeitpunkt: richtig }) })
  }
  return { wahl, verlauf }
}

describe('Automatische Auswahl', () => {
  it('beginnt mit einzelnen Zügen und viel Hilfe', () => {
    const { wahl } = uebe(EINHEIT, () => true)
    expect(wahl.map((w) => w.art).slice(0, 5)).toEqual(['feld', 'figur', 'drohung', 'feld', 'lohnt'])
    expect(wahl[0]).toMatchObject({ stufe: 1, pruefung: false, paar: 'dl', stellung: 'zug' })
    expect(wahl[5]).toMatchObject({ stufe: 3, pruefung: true })
  })

  it('bringt mit der Zeit alle Übungsarten, Aufbauten und Arten von Stellungen', () => {
    const { wahl } = uebe(60, () => true)
    expect(new Set(wahl.map((w) => w.art)).size).toBe(5)
    expect(new Set(wahl.map((w) => w.paar)).size).toBe(7)
    expect(new Set(wahl.map((w) => w.stellung)).size).toBe(4)
    expect(new Set(wahl.map((w) => w.id)).size, 'keine Stellung doppelt').toBe(60)
    expect(wahl.at(-2)!.stufe).toBe(3)
    // Jede sechste Stellung ist eine Prüfung ohne Hilfe.
    expect(wahl.every((w, i) => w.pruefung === (i % EINHEIT === EINHEIT - 1))).toBe(true)
  })

  it('gibt mehr Hilfe, wenn es nicht klappt, und bringt Verpatztes zurück', () => {
    const { wahl, verlauf } = uebe(40, (i) => i > 12)
    expect(stufeFuer(verlauf.slice(0, 12), null)).toBe(1)
    const zuerst = new Set(wahl.slice(0, 13).map((w) => w.id))
    expect(wahl.slice(13).some((w) => zuerst.has(w.id)), 'eine verpatzte Stellung kommt wieder').toBe(true)
  })

  it('öffnet die Aufbauten nacheinander', () => {
    expect(offenePaare([])).toEqual(['dl'])
    const gut = (thema: string): Aktivitaet => ({ typ: 'aufbau', zeit: '', thema, raetselId: 'x', richtig: true })
    expect(offenePaare([gut('dl'), gut('dl')])).toEqual(['dl', 'dt'])
  })

  it('mischt eigene Stellungen erst unter, wenn die Grundlagen sitzen', () => {
    const eigene = [{ ...AUFGABE, id: 'e1' }]
    expect(naechsteUebung(VORRAT, uebe(3, () => true).verlauf, eigene)!.id).not.toBe('e1')
    expect(naechsteUebung(VORRAT, uebe(9, () => true).verlauf, eigene)).toMatchObject({ id: 'e1', art: 'lohnt', stufe: 3, pruefung: true })
  })

  it('bietet nach Fehlern eine leichtere Stellung desselben Aufbaus an', () => {
    const schwer = VORRAT.find((a) => a.paar === 'dt' && a.art === 'reihe')!
    const u = einfachere(VORRAT, schwer, [])!
    expect(VORRAT.find((a) => a.id === u.id)).toMatchObject({ art: 'zug', paar: 'dt' })
    expect(u).toMatchObject({ art: 'feld', stufe: 1 })
  })

  it('zählt die vier Fähigkeiten getrennt', () => {
    const a = (rest: Partial<Aktivitaet>): Aktivitaet => ({ typ: 'aufbau', zeit: '', thema: 'dl', richtig: true, ...rest }) as Aktivitaet
    const stand = koennensstand([a({ figur: true, zielfeld: false }), a({ figur: true }), a({ folge: false, zeitpunkt: true })])
    expect(stand.map((s) => [s.koennen, s.richtig, s.gesamt])).toEqual([['figur', 2, 2], ['feld', 0, 1], ['folge', 0, 1], ['zeit', 1, 1]])
  })
})

describe('Ablauf einer Übung', () => {
  it('nimmt mit jeder Stufe Hilfen weg', () => {
    expect(ablauf('figur', 1, false)).toEqual(['hilft', 'fehlt', 'zug'])
    expect(ablauf('figur', 3, false)).toEqual(['zug', 'abwehr'])
    expect(ablauf('lohnt', 2, true)).toEqual(['zug'])
    for (const stufe of [1, 2, 3] as const) expect(ablauf('drohung', stufe, false)).toEqual(['zug', 'matt'])
  })
})
