import { describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { eroeffnungDer, ladeBuch } from './buch'
import { BESCHRIEBEN, ideeZu } from './ideen'
import buch from './buch.json'
import verzeichnis from './verzeichnis.json'

const NAMEN = [...(buch as { namen: string[] }).namen, ...(verzeichnis as unknown as { linien: [string][] }).linien.map(([n]) => n)].map((n) => n.replaceAll('|', ', '))

describe('Ideen hinter den Eröffnungen', () => {
  it('jede beschriebene Eröffnung und Variante gibt es wirklich', () => {
    // Auch der Anfang eines längeren Namens zählt, etwa „Sizilianische Verteidigung, Drachenvariante“.
    const bekannt = new Set(NAMEN.flatMap((n) => n.split(', ').map((_, i, teile) => teile.slice(0, i + 1).join(', '))))
    expect(BESCHRIEBEN.filter((f) => !bekannt.has(f))).toEqual([])
    expect(new Set(BESCHRIEBEN).size).toBe(BESCHRIEBEN.length)
  })

  it('zu jeder Eröffnung des Verzeichnisses gibt es für beide Seiten einen Satz', () => {
    const { linien } = verzeichnis as unknown as { linien: [string][] }
    for (const [name] of linien) {
      const idee = ideeZu(name.replaceAll('|', ', '))
      for (const satz of [idee?.w, idee?.b]) expect(satz, name).toMatch(/^[A-ZÄÖÜa-h].{15,140}\.$/)
    }
  })

  it('nimmt die Idee der genauesten Variante, sonst die der Eröffnung', () => {
    const giuoco = ideeZu('Italienische Partie, Giuoco Piano')
    expect(giuoco).not.toBeNull()
    expect(giuoco).not.toEqual(ideeZu('Italienische Partie'))
    expect(ideeZu('Italienische Partie, Giuoco Piano, Unbekannte Unterart')).toEqual(giuoco)
    expect(ideeZu('Italienische Partie, Unbekannte Variante')).toEqual(ideeZu('Italienische Partie'))
    expect(ideeZu('Unbekannte Eröffnung')).toBeNull()
  })

  it('behält den letzten bekannten Namen, wenn das Buch endet', async () => {
    await ladeBuch()
    const spiel = new Chess()
    const zuege = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'h4', 'a6', 'Rh3'].map((z) => spiel.move(z))
    expect(eroeffnungDer(zuege)).toMatch(/^Italienische Partie/)
    expect(eroeffnungDer([])).toBeNull()
  })
})
