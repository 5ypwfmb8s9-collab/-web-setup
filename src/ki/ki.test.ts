import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { absicht, stellungFuerDrohung } from '../coach/bester'
import { beurteile } from '../coach/einstufung'
import { kurs } from '../coach/strategie'
import { analyse } from '../coach/testhilfe'
import { ideenAus } from '../partie/ideen'
import type { Raetsel } from '../taktik/aufgaben'
import { aufgabenAuftrag, planAuftrag, zugAuftrag } from './auftrag'
import { kosten, modellZu } from './modelle'
import { pruefer, saeubere, type Grundlage } from './pruefung'
import { fertigeWerte } from './teiljson'

function spiele(...san: string[]) {
  const spiel = new Chess()
  return { spiel, zuege: san.map((s) => spiel.move(s)) }
}

describe('Teilweise angekommenes JSON', () => {
  const ganz = '{"urteil":"Er sagt \\"gut\\" zu e4.","besser":null,"zuege":[{"nr":1,"text":"Erster"},{"nr":2,"text":"Zweiter"}],"merksatz":"Ende"}'

  it('liest den vollständigen Text', () => {
    expect(fertigeWerte(ganz)).toEqual(JSON.parse(ganz))
  })

  it('zeigt an keiner Stelle einen halben Satz', () => {
    const erlaubt = new Set(['Er sagt "gut" zu e4.', 'Erster', 'Zweiter', 'Ende'])
    for (let n = 0; n <= ganz.length; n++) {
      const teil = fertigeWerte(ganz.slice(0, n)) as { urteil?: string; merksatz?: string; zuege?: { text?: string }[] }
      for (const t of [teil.urteil, teil.merksatz, ...(teil.zuege ?? []).map((z) => z.text)]) if (t !== undefined) expect(erlaubt.has(t), `${n}: ${t}`).toBe(true)
    }
    expect(fertigeWerte(ganz.slice(0, ganz.indexOf('Zweiter')))).toEqual({ urteil: 'Er sagt "gut" zu e4.', besser: null, zuege: [{ nr: 1, text: 'Erster' }, { nr: 2 }] })
  })

  it('verträgt Text, der kein JSON ist', () => {
    expect(fertigeWerte('Leider nein')).toEqual({})
    expect(fertigeWerte('')).toEqual({})
  })
})

describe('Kosten', () => {
  it('rechnet mit den Preisen des Modells', () => {
    expect(kosten(modellZu('claude-opus-5-6'), { input_tokens: 1_000_000, output_tokens: 1_000_000 })).toBeCloseTo(24)
    expect(kosten(modellZu('claude-haiku-5-5'), { input_tokens: 0, output_tokens: 0, cache_creation_input_tokens: 1_000_000, cache_read_input_tokens: 1_000_000 })).toBeCloseTo(0.135)
  })
})

describe('Faktenprüfung', () => {
  // Italienisch mit Sg5: Weiß greift f7 an, Schwarz hat mit d5 geantwortet.
  const { zuege } = spiele('e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5', 'Nxd5')
  const grundlage: Grundlage = {
    daten: 'Sg5 greift den Bauern auf f7 an. Sxd5 schlägt auf d5 zurück.',
    ich: 'w', stellungen: zuege.flatMap((z) => [z.before, z.after]), zuege, matt: [], prozente: [52, 48], beute: ['p'],
  }
  const pruefe = pruefer(grundlage)
  const stimmt = (t: string) => expect(pruefe(t), t).toBeNull()
  const falsch = (t: string) => expect(pruefe(t), t).not.toBeNull()

  it('lässt richtige Aussagen durch', () => {
    stimmt('Dein Springer greift zusammen mit dem Läufer auf c4 den Bauern auf f7 an.')
    stimmt('Nach Sg5 muss Schwarz mit d5 die Diagonale schließen.')
    stimmt('Der gegnerische Springer auf d5 steht jetzt im Zentrum.')
    stimmt('Mit exd5 tauschst du die Bauern, und Sxd5 schlägt zurück.')
    stimmt('Deine Gewinnchance liegt bei 52 Prozent.')
    stimmt('Der e5-Bauer nimmt dir d4 und f4 weg.')
    stimmt('Du gewinnst Zeit, weil die Dame noch nicht ziehen muss.')
    stimmt('Bring den Springer nach f3, bevor du angreifst.')
    stimmt('Deine Bauern auf a2 und h2 stehen noch am Anfang.')
  })

  it('erkennt Züge, die nicht in den Daten stehen', () => {
    falsch('Besser wäre Dh5 gewesen.')
    falsch('Danach folgt dxe5 mit Vorteil.')
    falsch('Mit 0-0 bringst du den König in Sicherheit.')
  })

  it('erkennt Figuren auf falschen Feldern oder mit falscher Farbe', () => {
    falsch('Dein Läufer auf b5 übt Druck aus.')
    falsch('Der Springer auf e6 ist stark.')
    falsch('Der gegnerische Läufer auf c4 zielt auf f7.')
    falsch('Der schwarze Springer auf g5 steht bedroht.')
    falsch('Deine Bauern auf a2 und h4 rücken vor.')
    falsch('Bring den Turm nach d1.')
    falsch('Der b5-Bauer hängt.')
  })

  it('erkennt erfundene Motive, Matts, Gewinne und Zahlen', () => {
    falsch('Damit fesselst du den Springer.')
    falsch('Der Springer gabelt Dame und Turm.')
    falsch('Schwarz droht matt.')
    falsch('Das setzt in drei Zügen matt.')
    falsch('Du gewinnst die Dame.')
    falsch('Damit verlierst du einen Turm.')
    falsch('Deine Gewinnchance steigt auf 80 Prozent.')
    falsch('Dein Turm kommt auf die offene a-Linie.')
    falsch('Dabei gibst du Schach.')
    stimmt('Du gewinnst einen Bauern.')
    stimmt('Dein Turm kommt auf die halboffene e-Linie.')
  })

  it('erkennt, ob eine Figur wirklich ungedeckt ist', () => {
    // Der Läufer auf c4 hat nach Sg5 keinen Verteidiger, der Bauer auf f7 wird vom König gedeckt.
    stimmt('Der Läufer auf c4 ist ungedeckt.')
    falsch('Der Bauer auf f7 hängt.')
  })

  it('nimmt die Zahl beim Matt genau', () => {
    const matt = pruefer({ ...grundlage, daten: 'Nach dem Zug kann der Gegner in 2 Zügen matt setzen.', matt: [2] })
    expect(matt('Der Gegner setzt dich in zwei Zügen matt.')).toBeNull()
    expect(matt('Der Gegner setzt dich in 3 Zügen matt.')).not.toBeNull()
  })

  it('übersetzt englische Kurzschrift und entfernt Auszeichnungen', () => {
    expect(saeubere('**Nach Nf3** folgt  Bxc4 und `Qd2`.')).toBe('Nach Sf3 folgt Lxc4 und Dd2.')
    expect(saeubere('Der B-Plan bleibt.')).toBe('Der B-Plan bleibt.')
  })
})

describe('Aufträge', () => {
  const { spiel, zuege } = spiele('e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6')
  const urteil = beurteile({ fenVorher: zuege[5].before, uci: 'g8f6', vorher: analyse([-10, 'g7g6', 'h5f3', 'g8f6'], ['#-1', 'g8f6', 'h5f7']), nachher: analyse(['#1', 'h5f7']) })

  it('gibt Claude Zug, Einstufung, Matt und den besseren Zug', () => {
    const a = zugAuftrag({ zuege, urteile: [null, null, null, null, null, urteil], index: 5, ich: 'b', niveau: 'einfach' })!.bau()
    expect(a.daten).toContain('Der Spieler hat Schwarz')
    expect(a.daten).toContain('Gespielter Zug: Sf6')
    expect(a.daten).toContain('Einstufung: Patzer')
    expect(a.daten).toContain('kann der Gegner in 1 Zügen matt setzen')
    expect(a.daten).toContain('Dxf7# (setzt matt)')
    expect(a.daten).toContain('Besserer Zug: g6')
    expect(a.daten).not.toContain('undefined')
  })

  it('übernimmt aus der Antwort nur, was stimmt', () => {
    const a = zugAuftrag({ zuege, urteile: [null, null, null, null, null, urteil], index: 5, ich: 'b', niveau: 'einfach' })!.bau()
    const { text, verworfen } = a.lies({
      urteil: 'Du greifst die Dame an, übersiehst aber Dxf7#: Dame und Läufer zielen beide auf f7, und das ist matt.',
      besser: 'g6 vertreibt die Dame und gewinnt den Turm.',
      gegner: 'Der Gegner will angreifen.',
      merksatz: 'Prüf vor jedem Zug, welche Felder der Gegner doppelt angreift.',
    })
    expect(text.urteil).toContain('Dxf7#')
    expect(text.besser).toBeUndefined()
    // Es gibt noch keine Antwort des Gegners, also auch nichts dazu zu sagen.
    expect(text.gegner).toBeUndefined()
    expect(text.merksatz).toBeDefined()
    expect(verworfen).toHaveLength(1)
  })

  it('gibt nur zu eigenen, beurteilten Zügen etwas in Auftrag', () => {
    expect(zugAuftrag({ zuege, urteile: [null, null, null, null, null, urteil], index: 4, ich: 'b', niveau: 'einfach' })).toBeNull()
    expect(zugAuftrag({ zuege, urteile: [], index: 5, ich: 'b', niveau: 'einfach' })).toBeNull()
  })

  it('ordnet die Texte den nächsten Zügen und Ideen zu', () => {
    const ideen = ideenAus(spiel.fen(), analyse(['#1', 'h5f7'], [300, 'h5f3', 'c6d4']))
    const a = planAuftrag({ fen: spiel.fen(), zuege, ich: 'w', ideen, tiefe: 18, kurs: null, absicht: null, niveau: 'einfach' })!
    const { daten, lies } = a.bau()
    expect(daten).toContain('1. Spieler: Dxf7# (setzt matt)')
    expect(daten).toContain('Bei bestem Spiel kann der Spieler in 1 Zügen matt setzen')
    const { text } = lies({ plan: 'Setz sofort matt.', zuege: [{ nr: 1, text: 'Dame und Läufer greifen f7 gemeinsam an.' }, { nr: 2, text: 'Der Turm auf a5 hilft.' }], andere: [], achtung: null })
    expect(text).toEqual({ plan: 'Setz sofort matt.', bester: undefined, zuege: { 0: 'Dame und Läufer greifen f7 gemeinsam an.' }, andere: {}, achtung: undefined })
  })

  it('gibt Claude dieselbe Strategie wie dem eigenen Coach: Ziel, Schritte, Absicht des Gegners, Grund und Ausblick', () => {
    const { spiel: s, zuege: z } = spiele('e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5')
    const varianten = analyse([30, 'c2c3', 'g8f6', 'd2d3', 'd7d6', 'e1g1'], [28, 'd2d3', 'g8f6', 'c2c3'], [20, 'e1g1', 'g8f6', 'd2d3']).varianten
    const k = kurs(s.fen(), varianten, z.at(-1)!)!
    const fenGegner = stellungFuerDrohung(s)!
    const will = absicht(fenGegner, { tiefe: 12, cp: 60, pv: ['g8f6', 'd2d3', 'd7d6'] }, varianten[0])!
    const ideen = ideenAus(s.fen(), { varianten })
    const { daten, lies } = planAuftrag({ fen: s.fen(), zuege: z, ich: 'w', ideen, tiefe: 18, kurs: k, absicht: will, niveau: 'stark' })!.bau()
    expect(daten).toContain('spielt regelmäßig und kennt die Fachwörter')
    expect(daten).toContain(`${k.ziel!.titel}. ${k.ziel!.warum}`)
    expect(daten).toContain(`- Schritt: ${k.ziel!.schritte.find((x) => !x.erledigt)!.text}`)
    expect(daten).toContain(`Absicht des Gegners: ${will.text}`)
    expect(daten).toMatch(/Warum der erste Zug der beste ist: \S/)
    expect(daten).toMatch(/Was die Fortsetzung erreicht: \S/)
    expect(daten).not.toMatch(/undefined|null|NaN/)
    // Über den Zug des Gegners darf Claude sprechen, über erfundene Züge nicht.
    const { text, verworfen } = lies({ plan: 'Der Gegner will Sf6 spielen und deinen Bauern auf e4 angreifen.', bester: 'Mit Sg5 greifst du f7 an.', zuege: [], andere: [], achtung: null })
    expect(text.plan).toContain('Sf6')
    expect(text.bester).toBeUndefined()
    expect(verworfen).toEqual([expect.stringContaining('bester: Der Zug Sg5')])
  })

  it('erfindet zu einer Stellung aus dem Training keinen Partieverlauf', () => {
    const { zuege: z } = spiele('e4', 'e5', 'Nf3', 'Nc6')
    const ideen = ideenAus(z[3].after, analyse([30, 'f1c4', 'g8f6'], [28, 'f1b5', 'a7a6']))
    const { daten } = planAuftrag({ fen: z[3].after, zuege: [z[3]], ich: 'w', ideen, tiefe: 18, kurs: null, absicht: null, niveau: 'mittel' })!.bau()
    expect(daten).toContain('Die Stellung stammt aus einer fremden Partie')
    expect(daten).not.toContain('Züge bisher')
  })

  it('erklärt gelöste Aufgaben samt falschem Versuch', () => {
    const r: Raetsel = { id: 'q3oXU', fen: 'r1b1k2r/2p2pp1/p1np1q1p/1pb1p3/4P3/PB1P3P/1PP2PP1/RN1QK1NR w KQkq - 0 10', zuege: ['b3d5', 'f6f2'], wertung: 471, themen: ['mateIn1', 'opening'], gespielt: 100 } as Raetsel
    const s = new Chess(r.fen)
    const davor = s.move({ from: 'b3', to: 'd5' })
    const falsch = new Chess(s.fen()).move({ from: 'c6', to: 'd4' })
    const loesung = s.move({ from: 'f6', to: 'f2' })
    const a = aufgabenAuftrag({ r, zuege: [davor, loesung], versuch: falsch, gruende: ['Danach kann Weiß sich retten.'], ursachen: ['Das Feld f2 deckt nur der König.'], aufgedeckt: false, niveau: 'mittel' })!.bau()
    expect(a.daten).toContain('Der Spieler hat Schwarz')
    expect(a.daten).toContain('1. Spieler: Dxf2# (setzt matt)')
    expect(a.daten).toContain('Falscher Versuch des Spielers: Sd4')
    expect(a.daten).toContain('Warum die Kombination möglich war: Das Feld f2 deckt nur der König.')
    expect(a.daten).toContain('kennt Fachwörter wie Gabel')
    const { text } = a.lies({ idee: 'Dame und Läufer zielen auf f2, das schwächste Feld neben dem König. Deshalb ist Dxf2# matt.', zuege: [], versuch: 'Sd4 lässt Weiß Zeit zur Verteidigung.', merksatz: 'Schau zuerst auf f2 und f7.' })
    expect(text.idee).toBeDefined()
    expect(text.versuch).toBeDefined()
  })
})
