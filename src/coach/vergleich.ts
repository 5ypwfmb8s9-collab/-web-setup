// Vergleicht, wohin zwei Zugfolgen führen. So findet der Coach auch dann einen echten Grund,
// wenn ein Zug weder Material noch Matt kostet: Er spielt beide Folgen von Stockfish ein paar
// Züge weiter und zählt, was sich unterscheidet.
import { Chess, type Color, type Square } from 'chess.js'
import { spieleUci } from '../game/notation'
import { andere, profil, schwacheBauern, type Profil } from './profil'
import { liste } from './sprache'

export type Thema = 'koenig' | 'schild' | 'entwicklung' | 'bauern' | 'freibauer' | 'zentrum' | 'aktivitaet'

export interface Unterschied {
  thema: Thema
  gewicht: number
  /** Was am besseren Zug besser ist. */
  dafuer: string
  /** Was am gespielten Zug stört. */
  dagegen: string
}

/** Stellung nach höchstens `anzahl` Halbzügen einer Folge. */
export function stellungNach(fen: string, folge: string[], anzahl: number): string {
  const spiel = new Chess(fen)
  for (const uci of folge.slice(0, anzahl)) if (!spieleUci(spiel, uci)) break
  return spiel.fen()
}

/** Bauern aus `a`, die es in `b` auf ihrer Linie nicht gibt. Ein Bauer, der nur weiter vorn steht, ist nicht neu. */
const neu = (a: Square[], b: Square[]) => a.filter((x) => !b.some((y) => y[0] === x[0]))

/** Alle nennenswerten Unterschiede aus Sicht von `farbe`, der größte zuerst. */
export function unterschiede(besser: Profil, gespielt: Profil, farbe: Color, warSicher = false, spaeterSicher = false): Unterschied[] {
  const gegner = andere(farbe)
  const [b, g] = [besser[farbe], gespielt[farbe]]
  const [bg, gg] = [besser[gegner], gespielt[gegner]]
  const liste_: Unterschied[] = []
  const dazu = (thema: Thema, gewicht: number, dafuer: string, dagegen: string) => liste_.push({ thema, gewicht, dafuer, dagegen })
  const mitDamen = gespielt.figuren.some((f) => f.art === 'q' && f.farbe === gegner)

  if (mitDamen && b.koenigSicher && !g.koenigSicher) {
    if (warSicher) dazu('koenig', 5, 'hält deinen König sicher', 'Dein König verliert danach seinen sicheren Platz.')
    else dazu('koenig', spaeterSicher ? 3.6 : 5, 'bringt den König in Sicherheit', spaeterSicher ? 'Dein König kommt dann erst später in Sicherheit.' : 'Dein König bleibt in der Mitte.')
  }
  if (mitDamen && b.koenigSicher && g.koenigSicher && b.schild > g.schild) dazu('schild', 4.2, 'lässt die Bauern vor dem König stehen', 'Vor deinem König fehlt danach ein Bauer.')
  if (gespielt.phase === 'eroeffnung' && b.daheim.length < g.daheim.length) dazu('entwicklung', 3.4, 'bringt eine Figur mehr ins Spiel', 'Du verlierst Zeit: Mit dem besten Zug wäre eine Figur mehr im Spiel.')
  if (besser.phase !== 'endspiel' && gg.daheim.length < bg.daheim.length) dazu('entwicklung', 2.6, 'hält den Gegner bei der Entwicklung auf', 'Der Gegner bringt in der Zeit eine Figur mehr ins Spiel.')

  const freiGegner = neu(gg.frei, bg.frei)
  if (freiGegner.length > 0) dazu('freibauer', 4.4, `verhindert den Freibauern auf ${freiGegner[0]}`, `Der Gegner bekommt einen Freibauern auf ${freiGegner[0]}.`)
  const freiIch = neu(b.frei, g.frei)
  if (freiIch.length > 0) dazu('freibauer', 3.8, `schafft einen Freibauern auf ${freiIch[0]}`, `Ein Freibauer auf ${freiIch[0]} war möglich.`)

  const schwach = neu(schwacheBauern(g), schwacheBauern(b))
  if (schwach.length > 0 && schwacheBauern(g).length > schwacheBauern(b).length) {
    dazu('bauern', 3.2, 'hält deine Bauern zusammen', `Dein Bauer auf ${schwach[0]} wird schwach: Kein anderer Bauer kann ihn decken.`)
  }
  const schwachGegner = neu(schwacheBauern(bg), schwacheBauern(gg))
  if (schwachGegner.length > 0 && schwacheBauern(bg).length > schwacheBauern(gg).length) {
    dazu('bauern', 3, `gibt dem Gegner einen schwachen Bauern auf ${schwachGegner[0]}`, `Der Gegner hätte einen schwachen Bauern auf ${schwachGegner[0]} bekommen.`)
  }
  const doppelt = g.doppelt.filter((l) => !b.doppelt.includes(l))
  if (doppelt.length > 0) dazu('bauern', 2.8, 'vermeidet einen Doppelbauern', `Du bekommst einen Doppelbauern auf der ${liste(doppelt.map((l) => `${l}-Linie`))}.`)

  const mitte = (b.zentrum - bg.zentrum) - (g.zentrum - gg.zentrum)
  if (mitte >= 3) dazu('zentrum', 1.4 + mitte * 0.35, 'gibt dir mehr Einfluss im Zentrum', 'Du überlässt dem Gegner mehr Einfluss im Zentrum.')
  const raum = (b.aktivitaet - bg.aktivitaet) - (g.aktivitaet - gg.aktivitaet)
  // Steht eine Seite gerade im Schach, lassen sich ihre Felder nicht zählen.
  if (raum >= 7 && [b, bg, g, gg].every((s) => s.reichweite.size > 0)) {
    dazu('aktivitaet', 1 + raum * 0.12, 'gibt deinen Figuren mehr Felder',
      g.aktivitaet < b.aktivitaet ? `Deine Figuren haben danach weniger Platz: ${g.aktivitaet} statt ${b.aktivitaet} Felder.` : 'Der Gegner bekommt für seine Figuren mehr Platz.')
  }
  return liste_.sort((x, y) => y.gewicht - x.gewicht)
}

/** Unterschiede zwischen der besten und der gespielten Folge, je vier Halbzüge weit. */
export function folgenUnterschied(fen: string, beste: string[], gespielt: string[], farbe: Color): Unterschied[] {
  const weit = Math.min(4, beste.length, gespielt.length)
  if (weit < 1) return []
  return unterschiede(profil(stellungNach(fen, beste, weit)), profil(stellungNach(fen, gespielt, weit)), farbe, profil(fen)[farbe].koenigSicher, profil(stellungNach(fen, gespielt, 10))[farbe].koenigSicher)
}
