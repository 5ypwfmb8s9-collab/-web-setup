// Prüft die Stellungen von „Matt aufbauen“ (scripts/aufbau.mjs) und alles, was der Coach dazu sagt. Jede wird ganz
// durchgerechnet. Das dauert, deshalb teilen sich mehrere Testdateien die Arbeit und laufen gleichzeitig.
import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { spieleUci } from '../game/notation'
import { beteiligte, drohtNach, gegnerName, gesucht, ladeAufbauten, laesstSichAbwehren, loesungen, probe, spieleNach, vorhabenVon, type Aufbauaufgabe } from './aufgabe'
import { abwehrzuege } from './bild'
import { abwehrfrage, denkfolge, drohfrage, helferDa, luecke, mattfelder, warumNichtDort } from './denkfolge'
import { entstehung } from './entstehung'
import { hauptgrund, merkmale } from './merkmale'
import { rueckblick } from './rueckblick'
import { beurteileZug, erkannt, lernziel, mattfolge, vorhabenNr, zugfrage, zugtipps } from './uebung'
import { wirkungen } from './wirkung'

export const TEILE = 4
const LANGE = 60_000

/** Jeder Satz an den Nutzer: höchstens zwölf Wörter, nichts Unfertiges. */
export function kurz(text: string, wo: string): void {
  if (text.includes('\n')) return text.split('\n').forEach((zeile) => kurz(zeile, wo))
  expect(text.split(' ').length, `${wo}: ${text}`).toBeLessThanOrEqual(12)
  expect(text, wo).not.toMatch(/undefined|null|NaN|\s{2}|\.\./)
  expect(text, wo).toMatch(/^[„A-ZÄÖÜ].*[.?!“]$/)
}

/** Ein Teil des Bestands, `teil` von 0 bis `TEILE` - 1. */
export async function pruefeTeil(teil: number): Promise<void> {
  const stellungen = (await ladeAufbauten()).filter((_, i) => i % TEILE === teil).map((a) => {
    const vor = spieleNach(a.start, a.vorher)
    const fen = vor.at(-1)!.after
    return { a, vor, fen, ich: new Chess(fen).turn(), ls: gesucht(a, fen, a.zuege) }
  })
  const mitAufbau = stellungen.filter(({ a }) => a.art === 'zug' || a.art === 'reihe')

  describe('Stellungen für „Matt aufbauen“', () => {
    it('sind Mittelspiele aus echten Partien, mit nur legalen Zügen', () => {
      for (const { a, vor, fen, ich } of stellungen) {
        expect(a.id, a.id).toMatch(/^a\w{8}\d+$/)
        expect(vor.length, a.id).toBeGreaterThan(0)
        expect(new Chess(fen).isCheck(), a.id).toBe(false)
        expect(new Set(a.zuege.map((z) => z.uci)).size, a.id).toBe(a.zuege.length)
        if (a.droht.length > 0) {
          const er = new Chess(fen)
          er.setTurn(ich === 'w' ? 'b' : 'w')
          expect(spieleNach(er.fen(), a.droht).length, a.id).toBe(a.droht.length)
        }
        const pruefe = (stand: string, zuege: Aufbauaufgabe['zuege']) => {
          // Der beste Zug steht vorn. An ihm misst die App alle anderen.
          expect(zuege[0].gewinn, a.id).toBe(Math.max(...zuege.map((z) => z.gewinn)))
          for (const z of zuege) {
            const weg = spieleNach(stand, [z.uci, ...z.folge])
            expect(z.gewinn, a.id).toBeGreaterThanOrEqual(0)
            expect(z.gewinn, a.id).toBeLessThanOrEqual(100)
            if (z.danach) pruefe(weg[1].after, z.danach)
          }
        }
        pruefe(fen, a.zuege)
      }
    }, LANGE)

    it('jede Lösung ist ein ruhiger Zug, nach dem genau das genannte Matt droht', () => {
      for (const { a, fen, ich, ls } of mitAufbau) {
        expect(ls.length, a.id).toBeGreaterThan(0)
        expect(ls[0].plan.paar, a.id).toBe(a.paar)
        for (const l of ls) {
          expect(probe(a.zuege, fen, l.wert), a.id).toBe('aufbau')
          const letzter = l.weg.at(-1)!
          expect(letzter.san, a.id).not.toMatch(/[+#]/)
          const spiel = new Chess(letzter.after)
          if (spiel.isGameOver()) throw new Error(`${a.id} ist zu Ende`)
          spiel.setTurn(ich)
          expect(spiel.move({ from: l.plan.zug.from, to: l.plan.zug.to, promotion: l.plan.zug.promotion }).san, a.id).toMatch(/#$/)
          // Vorher drohte dieses Matt noch nicht. Sonst wäre nichts aufzubauen.
          expect(drohtNach(l.weg[0].before, l.plan.zug.lan), a.id).toBe(false)
        }
        const eigene = ls[0].weg.filter((_, i) => i % 2 === 0)
        expect(eigene.length, a.id).toBe(a.art === 'zug' ? 1 : 2)
        expect(new Chess(fen).moves().some((san) => san.endsWith('#')), `${a.id}: schon Matt in einem`).toBe(false)
      }
    }, LANGE)

    it('unterscheidet Drohung und erzwungenes Matt durch vollständiges Durchspielen', () => {
      for (const { a, ls } of mitAufbau) {
        const letzter = ls[0].weg.at(-1)!
        const spiel = new Chess(letzter.after)
        const jedeAntwortVerliert = spiel.moves({ verbose: true }).every((z) => new Chess(z.after).moves().some((san) => san.endsWith('#')))
        expect(laesstSichAbwehren(letzter.after, ls[0].plan), a.id).toBe(!jedeAntwortVerliert)
        expect(lernziel(a, letzter), a.id).toBe(jedeAntwortVerliert ? 'erzwingen' : 'drohen')
        for (const x of abwehrzuege(letzter.after, ls[0].plan)) expect(new Chess(x.zug.after).moves().some((san) => san.endsWith('#')), a.id).toBe(false)
      }
    }, LANGE)

    it('„Jetzt angreifen“ endet matt, „Etwas anderes“ hat keinen guten Aufbau', () => {
      for (const { a, fen, ich, ls } of stellungen.filter((x) => x.a.art === 'sofort')) {
        const folge = mattfolge(fen)
        expect(folge.at(-1)?.san, a.id).toMatch(/#$/)
        expect(folge.length, a.id).toBeLessThanOrEqual(5)
        expect(ls, a.id).toEqual([])
        expect(beurteileZug(a, fen, a.zuege, folge[0], null, '').wert, a.id).toBe('richtig')
        expect(hauptgrund(merkmale(fen, ich, a.zuege, a.droht), true).dafuer, a.id).toBe(true)
        // Der dritte Tipp zeigt das Schach. Ein ruhiger Zug, der auch Matt droht, ist trotzdem kein Fehler.
        expect(zugtipps(a, fen, a.zuege)[2].zug, a.id).toEqual({ von: folge[0].from, nach: folge[0].to })
        for (const l of loesungen(fen, a.zuege)) expect(beurteileZug(a, fen, a.zuege, l.zug, null, '').wert, a.id).toBe('gut')
      }
      for (const { a, fen, ls } of stellungen.filter((x) => x.a.art === 'anders')) {
        expect(ls, a.id).toEqual([])
        const bester = spieleUci(new Chess(fen), a.zuege[0].uci)!
        expect(vorhabenVon(bester), a.id).not.toBe('angreifen')
        expect(beurteileZug(a, fen, a.zuege, bester, null, '').wert, a.id).toBe('richtig')
        // Der verlockende Angriff steht dabei und verliert deutlich.
        const angriff = a.zuege.filter((z) => vorhabenVon(spieleUci(new Chess(fen), z.uci)!) === 'angreifen' || drohtNach(fen, z.uci))
        expect(angriff.some((z) => a.zuege[0].gewinn - z.gewinn >= 10), a.id).toBe(true)
      }
    }, LANGE)

    it('haben zu jeder Frage eine richtige Antwort auf dem Brett', () => {
      for (const { a, fen, ich, ls } of mitAufbau) {
        const felder = mattfelder(ls, ich)
        expect(felder.length, a.id).toBeGreaterThan(0)
        for (const f of helferDa(fen, ls[0])) expect(new Chess(fen).get(f)?.color, a.id).toBe(ich)
        expect(erkannt(a, fen, ls[0].zug, true), a.id).toEqual({ figur: true, feld: true, zeit: true })
        expect(vorhabenNr(a), a.id).toBe(1)
      }
    }, LANGE)
  })

  describe('Was der Coach dazu sagt', () => {
    it('bleibt kurz und nennt nur Felder, die es zu sehen gibt', () => {
      for (const { a, vor, fen, ich, ls } of stellungen) {
        const gegner = gegnerName(ich)
        const frage = drohfrage(fen, ich, a.droht)
        expect(frage.optionen.length, a.id).toBeGreaterThanOrEqual(2)
        expect(new Set(frage.optionen).size, `${a.id}: ${frage.optionen}`).toBe(frage.optionen.length)
        kurz(frage.antwort.text, a.id)
        frage.irrtum.forEach((x, i) => i !== frage.richtig && kurz(x!, a.id))
        for (const o of frage.optionen) expect(o.split(' ').length, `${a.id}: ${o}`).toBeLessThanOrEqual(8)
        const tipps = zugtipps(a, fen, a.zuege)
        expect(tipps.length, a.id).toBe(3)
        for (const t of tipps) kurz(t.text, a.id)
        for (const z of a.zuege) {
          const zug = spieleUci(new Chess(fen), z.uci)!
          const u = beurteileZug(a, fen, a.zuege, zug, null, gegner)
          kurz(u.text, `${a.id} ${zug.san}`)
          for (const w of wirkungen(zug)) {
            kurz(w.text, `${a.id} ${zug.san}`)
            kurz(w.vorher, `${a.id} ${zug.san}`)
          }
        }
        const alleBefunde = merkmale(fen, ich, a.zuege, a.droht)
        expect(new Set(alleBefunde.map((b) => b.merkmal)).size, a.id).toBe(5)
        for (const b of alleBefunde) kurz(b.text, `${a.id} ${b.merkmal}`)
        kurz(hauptgrund(alleBefunde, a.art !== 'anders').text, a.id)
        const l = ls[0]
        if (!l) {
          const bester = spieleUci(new Chess(fen), a.zuege[0].uci)!
          const r = rueckblick(a, vor, a.art === 'sofort' ? mattfolge(fen) : [bester], null, null)
          for (const b of [...(r.vergleich ?? []), ...r.schritte, ...r.fragen]) kurz(b.text, a.id)
          continue
        }
        for (const x of denkfolge(fen, l, a.droht, l.wert.folge[0])) kurz(x.text, a.id)
        const letzter = l.weg.at(-1)!
        const abwehr = abwehrfrage(letzter.after, l.plan, ich, l.weg.length > 1 ? undefined : l.wert.folge[0])
        expect(new Set(abwehr.optionen).size, a.id).toBe(abwehr.optionen.length)
        kurz(abwehr.antwort.text, a.id)
        const r = rueckblick(a, vor, l.weg, l, l.plan)
        expect(r.vergleich, a.id).toHaveLength(2)
        expect(r.schritte.length, a.id).toBeGreaterThan(0)
        expect(r.fragen, a.id).toHaveLength(5)
        for (const b of [...r.vergleich!, ...r.schritte, ...r.fragen]) kurz(b.text, a.id)
        for (const f of ['figur', 'feld', 'reihenfolge', 'drohung', 'lohnt'] as const) for (const stufe of [1, 2, 3] as const) kurz(zugfrage(f, stufe, false, l, fen, 0, 'heranholen'), a.id)
        if (l.weg.length > 1) {
          const lu = luecke(l.zug.after, ich, l.plan, ls.filter((x) => x.zug.lan === l.zug.lan).flatMap((x) => x.weg.slice(2, 3)))
          kurz(lu.text, a.id)
          kurz(lu.frage, a.id)
          expect(lu.felder.length, a.id).toBeGreaterThan(0)
        }
      }
    }, LANGE)

    it('„So entstand der Angriff“ endet mit dem Zug, der Matt droht', () => {
      for (const { a, vor, ls } of mitAufbau) {
        const zuege = [...vor, ...ls[0].weg]
        const schritte = entstehung(zuege, beteiligte(ls[0].plan))
        expect(schritte.at(-1)!.zug.lan, a.id).toBe(zuege.at(-1)!.lan)
        expect(schritte.at(-1)!.text, a.id).toMatch(/^Jetzt drohst du auf/)
        for (const s of schritte) expect(s.zug.color, a.id).toBe(ls[0].zug.color)
      }
    }, LANGE)

    it('sagt zu jedem falsch angetippten Mattfeld etwas, das auf dem Brett stimmt', () => {
      for (const { a, fen, ich, ls } of mitAufbau.filter((_, i) => i % 5 === 0)) {
        const koenig = ls[0].plan.koenig
        const falsch = [koenig, 'a1', 'h8', 'e4', 'f7', 'g6', 'h7'].filter((f) => !mattfelder(ls, ich).includes(f as never))
        for (const f of falsch) kurz(warumNichtDort(fen, f as never, ich), `${a.id} ${f}`)
      }
    }, LANGE)
  })
}
