import { beforeEach, describe, expect, it } from 'vitest'
import { einstellung, setzeEinstellung } from '../speicher/einstellungen'
import { KURSE } from './kurse'
import { lieblingeAus, lieblingEintrag, lieblingKurs, setzeLiebling } from './lieblinge'
import { baueVerzeichnis } from './verzeichnis'
import daten from './verzeichnis.json'

const v = baueVerzeichnis(daten as unknown as Parameters<typeof baueVerzeichnis>[0])
const italienisch = KURSE.find((k) => k.id === 'italienisch')!
const sizilianisch = v.nachId.get('e4_c5')!

beforeEach(() => setzeEinstellung('lieblinge', []))

describe('Lieblingseröffnungen', () => {
  it('die neueste steht vorn, jede nur einmal, und ohne Herz ist sie wieder weg', () => {
    setzeLiebling(lieblingKurs(italienisch), true)
    setzeLiebling(lieblingEintrag(sizilianisch), true)
    expect(einstellung('lieblinge')).toEqual(['v:e4_c5', 'k:italienisch'])
    setzeLiebling(lieblingKurs(italienisch), true)
    expect(einstellung('lieblinge')).toEqual(['k:italienisch', 'v:e4_c5'])
    setzeLiebling(lieblingEintrag(sizilianisch), false)
    expect(einstellung('lieblinge')).toEqual(['k:italienisch'])
  })

  it('findet Kurse sofort und Einträge, sobald das Verzeichnis geladen ist', () => {
    const kennungen = ['v:e4_c5', 'k:italienisch']
    expect(lieblingeAus(kennungen, null)).toEqual([{ kurs: italienisch }])
    expect(lieblingeAus(kennungen, v)).toEqual([{ eintrag: sizilianisch }, { kurs: italienisch }])
  })

  it('übergeht, was es nicht oder nicht mehr gibt', () => {
    expect(lieblingeAus(['k:weg', 'v:weg', 'e4_c5', '', 'x:italienisch'], v)).toEqual([])
  })
})
