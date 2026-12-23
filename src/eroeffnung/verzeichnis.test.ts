import { Chess, type Move } from 'chess.js'
import { beforeAll, describe, expect, it } from 'vitest'
import { berechneterGrund, grundZu } from './gruende'
import { kennung } from './kennung'
import { adresseZu, kennungZu, naechsteWiederholung } from './lernstand'
import {
  alsZugfolge, baueVerzeichnis, eintragDer, fortsetzungen, idAus, istRiskant, kursZu, ladeVerzeichnis, lernSeite, ohneSchach, risiko, seiteVon, suche, type Verzeichnis,
} from './verzeichnis'
import daten from './verzeichnis.json'

const v: Verzeichnis = baueVerzeichnis(daten as unknown as Parameters<typeof baueVerzeichnis>[0])
const spiele = (...sans: string[]): Move[] => {
  const spiel = new Chess()
  return sans.map((san) => spiel.move(san))
}
const namen = (text: string, n = 5) => suche(v, text).slice(0, n).map((e) => e.name)

beforeAll(ladeVerzeichnis)

describe('Verzeichnis der Eröffnungen', () => {
  it('hat viele Eröffnungen, jede mit eigenem Namen und eigener Zugfolge', () => {
    expect(v.eintraege.length).toBeGreaterThan(800)
    expect(v.nachId.size).toBe(v.eintraege.length)
    expect(v.nachStellung.size).toBe(v.eintraege.length)
    expect(new Set(v.eintraege.map((e) => e.name)).size).toBe(v.eintraege.length)
    expect(new Set(v.familien.map((f) => f.kurz)).size).toBe(v.familien.length)
    for (const f of v.familien) expect(f.kurz).toMatch(/^[a-z0-9-]+$/)
  })

  it('alle Züge sind legal, und die Stellung passt zur gespeicherten Kennung', () => {
    for (const e of v.eintraege) {
      const spiel = new Chess()
      for (const [i, san] of e.zuege.entries()) {
        expect(spiel.move(san).san, e.name).toBe(san)
        if (i === e.laenge - 1) expect(v.nachStellung.get(kennung(spiel.fen())), e.name).toBe(e)
      }
      expect(e.laenge).toBeLessThanOrEqual(e.zuege.length)
      expect(e.weiss).toBeGreaterThanOrEqual(0)
      expect(e.weiss).toBeLessThanOrEqual(100)
    }
  })

  it('erkennt eine Eröffnung auch bei anderer Zugreihenfolge und nach dem letzten Namen', () => {
    const direkt = eintragDer(v, spiele('d4', 'd5', 'c4', 'e6'))
    expect(direkt?.e.familie).toBe('Abgelehntes Damengambit')
    expect(eintragDer(v, spiele('c4', 'e6', 'd4', 'd5'))?.e).toBe(direkt?.e)
    expect(eintragDer(v, spiele('d4', 'd5', 'c4', 'e6', 'h4'))).toEqual({ e: direkt?.e, nach: 4 })
    expect(eintragDer(v, [])).toBeNull()
  })

  it('weiß, wer sich für die Eröffnung entscheidet', () => {
    expect(seiteVon(v.nachId.get('e4_c5')!)).toBe('b')
    expect(seiteVon(v.nachId.get('e4_e5_Nf3_Nc6_Bb5')!)).toBe('w')
  })
})

describe('Suche', () => {
  it('findet nach Teilen des Namens, ohne Umlaute und Bindestriche', () => {
    expect(namen('sizil')[0]).toBe('Sizilianische Verteidigung')
    expect(namen('koenigsindisch')[0]).toMatch(/^Königsindisch/)
    expect(namen('königsindische verteidigung')[0]).toBe('Königsindische Verteidigung')
    expect(namen('caro kann')[0]).toMatch(/^Caro-Kann/)
    expect(namen('drachen').every((n) => /Drachen/.test(n))).toBe(true)
    expect(namen('gibtesnicht')).toEqual([])
    expect(namen('   ')).toEqual([])
  })

  it('kennt die gängigen englischen Namen', () => {
    expect(namen('ruy lopez')[0]).toBe('Spanische Partie')
    expect(namen('sicilian dragon')[0]).toMatch(/^Sizilianische Verteidigung, .*Drachen/)
    expect(namen('queens gambit')[0]).toMatch(/Damengambit/)
    expect(namen("king's indian")[0]).toMatch(/^Königsindisch/)
    expect(namen('london system')[0]).toMatch(/London/)
    expect(namen('scandinavian')[0]).toBe('Skandinavische Verteidigung')
  })

  it('versteht Zugfolgen auf Deutsch und auf Englisch', () => {
    expect(alsZugfolge('1. e4 c5 2. Sf3')).toEqual(['e4', 'c5', 'Nf3'])
    expect(alsZugfolge('e4 e5 Nf3 Nc6 Bb5')).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'])
    expect(alsZugfolge('1.e4 e5 2.Sf3 Sc6 3.Lc4 Lc5 4.0-0')).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'O-O'])
    expect(alsZugfolge('e4 d5 exd5 Dxd5')).toEqual(['e4', 'd5', 'exd5', 'Qxd5'])
    expect(alsZugfolge('drachen')).toBeNull()
    expect(namen('1. e4 c5')[0]).toBe('Sizilianische Verteidigung')
    expect(suche(v, 'e4 c5 Sf3').every((e) => e.id.startsWith('e4_c5_Nf3'))).toBe(true)
  })
})

describe('Übliche Züge je Stellung', () => {
  it('kennt die Grundstellung, die häufigsten Züge zuerst', () => {
    const erste = fortsetzungen(new Chess().fen())
    expect(erste[0].san).toBe('e4')
    expect(erste.length).toBeGreaterThan(8)
    for (const [i, f] of erste.entries()) if (i > 0) expect(f.anteil).toBeLessThanOrEqual(erste[i - 1].anteil)
  })

  it('auf dem Weg jeder Eröffnung geht es mit legalen Zügen weiter, und ihr eigener ist fast immer dabei', () => {
    const fehlt: string[] = []
    const gesehen = new Set<string>()
    for (const e of v.eintraege) {
      const spiel = new Chess()
      for (let i = 0; i < e.laenge; i++) {
        const fen = spiel.fen()
        const zug = spiel.move(e.zuege[i])
        if (gesehen.has(zug.after)) continue
        gesehen.add(zug.after)
        const liste = fortsetzungen(fen)
        // Sehr seltene Stellungen stehen nicht in den Daten. Dann bleibt die Liste ganz leer.
        if (liste.length === 0) continue
        const legal = new Set(new Chess(fen).moves().map(ohneSchach))
        for (const f of liste) {
          expect(legal.has(f.san), `${e.name}: ${f.san}`).toBe(true)
          expect(['', '?!', '?', '??']).toContain(f.zeichen)
        }
        if (i === e.laenge - 1 && !liste.some((f) => f.san === ohneSchach(zug.san))) fehlt.push(e.name)
      }
    }
    // Ein paar Eröffnungen entstehen fast nur über eine andere Zugfolge.
    expect(fehlt.length, fehlt.join('; ')).toBeLessThan(10)
  })

  it('markiert bekannte Fehler und nicht die Hauptzüge', () => {
    const nach = (...sans: string[]) => fortsetzungen(spiele(...sans).at(-1)!.after)
    const zeichen = (liste: ReturnType<typeof nach>, san: string) => liste.find((f) => f.san === san)?.zeichen
    // Damiano: f6 verliert nach Sxe5.
    expect(zeichen(nach('e4', 'e5', 'Nf3'), 'f6')).toMatch(/^\?/)
    expect(zeichen(nach('e4', 'e5', 'Nf3'), 'Nc6')).toBe('')
    expect(zeichen(nach('e4', 'c5'), 'Nf3')).toBe('')
    expect(zeichen(nach('d4', 'd5'), 'c4')).toBe('')
  })
})

describe('Gründe für Eröffnungszüge', () => {
  it('nimmt den Text aus dem Kurs, wenn es ihn für diese Seite gibt', () => {
    const zuege = spiele('e4', 'e5', 'Nf3', 'Nc6', 'Bc4')
    expect(grundZu(zuege, 'w')).not.toBe(berechneterGrund(zuege[4], zuege[3]))
  })

  it('spricht niemanden an, wenn keine Seite gewählt ist', () => {
    for (const e of v.eintraege.slice(0, 150)) {
      const zuege = spiele(...e.zuege)
      for (let n = 1; n <= zuege.length; n++) expect(grundZu(zuege.slice(0, n), null), e.name).not.toMatch(/\b(du|dein\w*|dir|dich)\b/i)
    }
  })

  it('sagt es dazu, wenn eine Figur auf f7 oder f2 zielt', () => {
    const z = spiele('e4', 'e5', 'Bc4')
    expect(berechneterGrund(z[2], z[1])).toBe('Entwickelt den Läufer und zielt auf f7, das nur der König deckt.')
    const s = spiele('e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5')
    expect(berechneterGrund(s[5], s[4])).toBe('Entwickelt den Läufer und zielt auf f2, das nur der König deckt.')
    const e = spiele('e4', 'e6', 'Bc4')
    expect(berechneterGrund(e[2], e[1])).not.toMatch(/f7/)
  })
})

describe('Lernstand', () => {
  it('verweist auf den passenden Kurs, aber nicht bei den ersten zwei Zügen', () => {
    expect(kursZu(v.nachId.get('e4_c5')!)).toBeNull()
    expect(kursZu(v.nachId.get('e4_e5_Nf3_Nc6_Bb5')!)?.kurs.name).toMatch(/Spanisch/)
  })

  it('schlägt zum Wiederholen vor, was am längsten her ist', () => {
    const e = v.nachId.get('e4_c5')!
    expect(kennungZu(e, 'b')).toBe('v:e4_c5')
    expect(kennungZu(e, 'w')).toBe('v:e4_c5/w')
    expect(naechsteWiederholung(['v:e4_c5/w', 'v:e4_e5'], v)).toEqual({ name: 'Sizilianische Verteidigung', zu: '/lernen/linie/e4_c5/w' })
    // Solange das Verzeichnis lädt, kommt der erste Kurs an die Reihe.
    expect(naechsteWiederholung(['v:e4_c5', 'italienisch:0'], null)?.zu).toBe('/lernen/eroeffnung/italienisch/0')
    expect(naechsteWiederholung(['weg:3'], v)).toBeNull()
  })

  it('die Adresse einer Zugfolge ist umkehrbar', () => {
    expect(idAus(['e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'Nf6', 'Qxf7#'])).toBe('e4_e5_Qh5_Nc6_Bc4_Nf6_Qxf7')
  })

  it('sagt ehrlich, wenn eine Eröffnung riskant ist, und lehrt sie von der anderen Seite', () => {
    const damiano = v.eintraege.find((e) => e.name === 'Königsbauernspiel, Damiano-Verteidigung')!
    expect(seiteVon(damiano)).toBe('b')
    expect(lernSeite(damiano)).toBe('w')
    expect(adresseZu(damiano)).toBe(`/lernen/linie/${damiano.id}/w`)
    expect(risiko(damiano, 'w')).toMatch(/^Stockfish sieht Schwarz hier etwa \d,\d Bauern im Nachteil\. Hier lernst du, wie du das ausnutzt\.$/)
    expect(risiko(damiano, 'b')).toContain('zu riskant')
    const italienisch = v.eintraege.find((e) => e.name === 'Italienische Partie')!
    expect(risiko(italienisch, 'w')).toBeNull()
    expect(adresseZu(italienisch)).toBe(`/lernen/linie/${italienisch.id}`)
    // Wer die riskante Seite gelernt hat, wiederholt auch diese.
    expect(naechsteWiederholung([kennungZu(damiano, 'b')], v)?.zu).toBe(`/lernen/linie/${damiano.id}`)
    // Die bekannten, soliden Eröffnungen sind alle ohne Hinweis.
    expect(v.familien.slice(0, 12).filter((f) => istRiskant(f.haupt))).toEqual([])
  })
})
