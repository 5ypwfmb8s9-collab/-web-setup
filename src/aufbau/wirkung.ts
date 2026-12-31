// Was hat sich durch einen Aufbauzug am gegnerischen König verändert? Vorher und nachher werden mit denselben
// gemessenen Merkmalen verglichen wie bei „Matt vorbereiten“. Jeder Satz hat höchstens zwölf Wörter.
import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js'
import type { Pfeil } from '../brett/Brett'
import { mattMitSchach } from '../coach/matt'
import { WERT, materialbilanz } from '../coach/material'
import { andere, koenigszone } from '../coach/profil'
import { DEIN, DEINEM, DEINEN, NAME, gross, liste, mehrzahl } from '../coach/sprache'
import { spieleUci, uciVon, zugInWorten } from '../game/notation'
import { koenigslage } from '../taktik/angriff'
import { mattAus, sperrt } from '../taktik/matt'
import { abwehrzuege, amZugWaere, gemerkt, kannMatt, mattplaene, type Mattplan } from './bild'

export type Wirkungsart = 'drohung' | 'mattfeld' | 'gemeinsam' | 'geschuetzt' | 'flucht' | 'bahn' | 'dabei' | 'ziel' | 'naeher'

export interface Wirkung {
  art: Wirkungsart
  text: string
  /** Dasselbe vor dem Zug: was da noch nicht ging. */
  vorher: string
  felder: Square[]
  pfeile: Pfeil[]
}

const weg = (von: Square, nach: Square): Pfeil => ({ von, nach, farbe: 'weg' })
const matt = (von: Square, nach: Square): Pfeil => ({ von, nach, farbe: 'matt' })
/** „Er“ oder „Sie“ */
export const ER = (art: PieceSymbol) => (art === 'q' ? 'Sie' : 'Er')

/** Die Pfeile zum drohenden Matt: Wer zieht wohin, und wer hilft auf welches Feld? */
export function planPfeile(plan: Mattplan): Pfeil[] {
  const m = mattAus(plan.zug.after)
  const h = m?.helfer.find((x) => x.feld === plan.helfer?.feld)
  const nach = h && (h.deckt.some((f) => f.feld === plan.mattfeld) ? plan.mattfeld : sperrt(h, m!)[0])
  return [matt(plan.geber.feld, plan.mattfeld), ...(nach ? [weg(h.feld, nach)] : [])]
}

/** Die beiden Aufgaben, die zusammen das Matt ergeben. */
export function aufgabenText(plan: Mattplan): string[] {
  const m = mattAus(plan.zug.after)
  const h = m?.helfer.find((x) => x.feld === plan.helfer?.feld)
  const erster = `${gross(DEIN[plan.geber.art])} setzt auf ${plan.mattfeld} matt.`
  if (!h) return [erster]
  if (h.deckt.some((f) => f.feld === plan.mattfeld)) return [erster, `${gross(DEIN[h.art])} deckt ${plan.geber.art === 'q' ? 'sie' : 'ihn'} dort.`]
  const felder = sperrt(h, m!)
  return felder.length > 0 ? [erster, `${gross(DEIN[h.art])} nimmt dem König ${liste(felder.slice(0, 2))}.`] : [erster]
}

/** Schachs der Dame direkt neben dem König, bei denen niemand sie schlagen kann. */
const geschuetzteSchachs = gemerkt((fen: string, ich: Color): Move[] => {
  const spiel = amZugWaere(fen, ich)
  if (!spiel?.moves({ piece: 'q' }).some((san) => san.endsWith('+'))) return []
  return spiel.moves({ verbose: true, piece: 'q' }).filter((z) => {
    if (!z.san.endsWith('+')) return false
    const danach = new Chess(z.after)
    const koenig = danach.findPiece({ type: 'k', color: danach.turn() })[0]
    return koenigszone(koenig, danach.turn()).includes(z.to) && danach.moves({ verbose: true }).every((a) => a.to !== z.to)
  })
}, (fen, ich) => fen + ich)

/**
 * Alles, was der Zug am gegnerischen König verändert, das Wichtigste zuerst. `naechster` ist der geprüfte Zug, mit dem
 * der Aufbau weitergeht. Er zählt nur, wenn sich am König selbst noch nichts getan hat. `mattfeld` ist das Feld, auf dem
 * später matt gesetzt wird, falls man es schon verraten darf.
 */
export const wirkungen = gemerkt((zug: Move, ...[naechster, mattfeld]: [naechster?: string, mattfeld?: Square]): Wirkung[] => {
  const ich = zug.color
  const [vor, nach] = [koenigslage(zug.before, ich), koenigslage(zug.after, ich)]
  const [davor, danach] = [new Chess(zug.before), new Chess(zug.after)]
  const art = (f: Square) => danach.get(f)!.type
  const funde: Wirkung[] = []
  const plan = mattplaene(zug.after, ich)[0]
  if (plan) funde.push({ art: 'drohung', text: `Jetzt drohst du auf ${plan.mattfeld} matt.`, vorher: kannMatt(zug.before, ich) ? 'Matt drohte schon vorher.' : 'Vorher drohte noch kein Matt.', felder: [plan.mattfeld], pfeile: planPfeile(plan) })

  if (!plan && mattfeld && danach.attackers(mattfeld, ich).includes(zug.to) && !davor.attackers(mattfeld, ich).includes(zug.from)) {
    funde.push({ art: 'mattfeld', text: `${gross(DEIN[art(zug.to)])} zielt jetzt auf ${mattfeld}. Dort willst du mattsetzen.`, vorher: `Vorher zielte ${DEIN[zug.piece]} noch nicht auf ${mattfeld}.`, felder: [mattfeld], pfeile: [weg(zug.to, mattfeld)] })
  }

  /** Warum das Feld vorher noch kein Ziel war. */
  const vorherAm = (feld: Square, noetig: (meine: Square[]) => boolean, sonst: string) => {
    if (davor.get(feld)?.color === ich) return `Vorher stand ${DEIN[davor.get(feld)!.type]} selbst auf ${feld}.`
    return noetig(vor.am.find((z) => z.feld === feld)?.meine ?? []) ? `Vorher war ${feld} noch verteidigt.` : sonst
  }

  // ---------- Zwei Figuren, ein Feld ----------
  const frueher = (feld: Square) => vor.ziele.find((z) => z.feld === feld)?.meine.length ?? 0
  const schwer = (z: { meine: Square[] }) => z.meine.some((f) => art(f) === 'q' || art(f) === 'r')
  const gemeinsam = nach.ziele.filter((z) => z.meine.length > 1 && schwer(z) && frueher(z.feld) < 2)
    .sort((a, b) => Number(b.meine.some((f) => art(f) === 'q')) - Number(a.meine.some((f) => art(f) === 'q')))[0]
  if (gemeinsam) {
    const zwei = [...gemeinsam.meine].sort((a, b) => Number(b === zug.to) - Number(a === zug.to) || WERT[art(b)] - WERT[art(a)]).slice(0, 2).sort((a, b) => WERT[art(b)] - WERT[art(a)])
    const paar = art(zwei[0]) === art(zwei[1]) ? `Deine ${mehrzahl(art(zwei[0]))}` : `${NAME[art(zwei[0])]} und ${NAME[art(zwei[1])]}`
    funde.push({ art: 'gemeinsam', text: `${paar} zielen jetzt gemeinsam auf ${gemeinsam.feld}.`, vorher: vorherAm(gemeinsam.feld, (m) => m.length > 1, `Vorher zielte höchstens eine Figur auf ${gemeinsam.feld}.`), felder: [gemeinsam.feld], pfeile: zwei.map((f) => weg(f, gemeinsam.feld)) })
  }

  // ---------- Geschütztes Schach ----------
  const vorher = amZugWaere(zug.before, ich)
  const nachher = amZugWaere(zug.after, ich)
  const schach = nachher && vorher && geschuetzteSchachs(zug.before, ich).length === 0 ? geschuetzteSchachs(zug.after, ich)[0] : undefined
  if (schach) funde.push({ art: 'geschuetzt', text: 'Deine Dame kann jetzt geschützt Schach geben.', vorher: 'Vorher hatte deine Dame kein geschütztes Schach.', felder: [schach.to], pfeile: [weg(schach.from, schach.to)] })

  // ---------- Fluchtfelder ----------
  const zu = vor.flucht.filter((f) => !nach.flucht.includes(f))
  if (zu.length > 0) funde.push({ art: 'flucht', text: `Der König kann nicht mehr nach ${liste(zu.slice(0, 2)).replace(' und ', ' oder ')}.`, vorher: `Vorher konnte der König noch nach ${liste(zu.slice(0, 2)).replace(' und ', ' oder ')}.`, felder: zu, pfeile: [] })

  // ---------- Freie Bahn für eine andere Figur ----------
  for (const f of nach.am) {
    if (danach.get(f.feld)?.color === ich) continue
    const neu = danach.attackers(f.feld, ich).find((x) => x !== zug.to && 'qrb'.includes(art(x)) && !davor.attackers(f.feld, ich).includes(x))
    if (!neu) continue
    funde.push({ art: 'bahn', text: `${gross(DEIN[art(neu)])} hat jetzt freie Bahn nach ${f.feld}.`, vorher: `Vorher war ${DEINEM[art(neu)]} der Weg versperrt.`, felder: [f.feld], pfeile: [weg(neu, f.feld)] })
    break
  }

  // ---------- Eine Figur mehr ----------
  const trifft = (lage: typeof vor, von: Square) => lage.am.filter((f) => f.meine.includes(von)).map((f) => f.feld)
  const [zielteAuf, zieltAuf] = [trifft(vor, zug.from), trifft(nach, zug.to)]
  const besteZuerst = [...zieltAuf].sort((a, b) => Number(nach.ziele.some((z) => z.feld === b)) - Number(nach.ziele.some((z) => z.feld === a)))
  if (zielteAuf.length === 0 && zieltAuf.length > 0) {
    funde.push({ art: 'dabei', text: `${gross(DEIN[art(zug.to)])} hilft jetzt mit. ${ER(art(zug.to))} zielt auf ${besteZuerst[0]}.`, vorher: `Vorher zielte ${DEIN[zug.piece]} auf kein Feld am König.`, felder: [besteZuerst[0]], pfeile: [weg(zug.to, besteZuerst[0])] })
  }
  const neuesZiel = nach.ziele.find((z) => z.meine.includes(zug.to) && !vor.ziele.some((x) => x.feld === z.feld))
  if (neuesZiel && !gemeinsam) {
    funde.push({ art: 'ziel', text: `Nur der König deckt ${neuesZiel.feld}. ${gross(DEIN[art(zug.to)])} zielt jetzt darauf.`, vorher: vorherAm(neuesZiel.feld, (m) => m.includes(zug.from), `Vorher zielte ${DEIN[zug.piece]} noch nicht auf ${neuesZiel.feld}.`), felder: [neuesZiel.feld], pfeile: [weg(zug.to, neuesZiel.feld)] })
  }

  // ---------- Auf dem Weg ----------
  const weiter = naechster && nachher ? spieleUci(nachher, naechster) : null
  if (weiter && !(vorher && vorher.moves({ verbose: true }).some((z) => uciVon(z) === naechster))) {
    funde.push({
      art: 'naeher', felder: [weiter.to], pfeile: [weg(weiter.from, weiter.to)], vorher: `Vorher ging ${zugInWorten(weiter)} noch nicht.`,
      text: weiter.from === zug.to ? `Von ${zug.to} geht es weiter nach ${weiter.to}.` : `Jetzt kann ${DEIN[weiter.piece]} nach ${weiter.to}.`,
    })
  }
  return funde
}, (zug, ...rest) => [zug.before, zug.lan, ...rest].join())

export interface Grund {
  text: string
  felder: Square[]
  pfeile: Pfeil[]
}

const rot = (z: Move): Pfeil => ({ von: z.from, nach: z.to, farbe: 'rot' })

/** Warum ein verlockender Zug scheitert. `folge` ist die Antwort laut Stockfish und wie es danach weitergeht. */
export function warumScheitert(zug: Move, folge: string[], gegner: string): Grund {
  const spiel = new Chess(zug.after)
  const antwort = folge[0] ? spieleUci(spiel, folge[0]) : null
  if (!antwort) return { text: 'So kommt dein Angriff nicht weiter.', felder: [], pfeile: [] }
  const er = antwort.color
  const mit = (text: string, felder: Square[] = [antwort.to]): Grund => ({ text, felder, pfeile: [rot(antwort)] })
  if (spiel.isCheckmate()) return mit(`${gegner} setzt dich danach sofort matt.`)
  if (antwort.captured && antwort.to === zug.to) return mit(`${gegner} schlägt dort einfach ${DEINEN[zug.promotion ?? zug.piece]}.`)
  const matt = spiel.isCheck() ? null : amZugWaere(spiel.fen(), er)
  const drohtMatt = matt && mattMitSchach(matt.fen(), 1)
  if (drohtMatt) return { ...mit(`${gegner} droht danach selbst matt auf ${drohtMatt.zug.to}.`, [drohtMatt.zug.to]), pfeile: [rot(antwort), rot(drohtMatt.zug)] }
  const bilanz = materialbilanz(zug.before, [uciVon(zug), ...folge], andere(er))
  if (antwort.captured && bilanz.wert < 0) return mit(`${gegner} schlägt danach ${DEINEN[antwort.captured]} auf ${antwort.to}.`)
  const plan = mattplaene(zug.after, zug.color)[0]
  const abwehr = plan ? abwehrzuege(zug.after, plan) : []
  const wehrtAb = abwehr.some((a) => uciVon(a.zug) === folge[0])
  const bedraengt = !antwort.captured && spiel.attackers(zug.to, er).includes(antwort.to)
  if (bedraengt) return mit(`${gegner} ${wehrtAb ? 'wehrt ab und ' : ''}greift ${DEINEN[zug.promotion ?? zug.piece]} an.`, [zug.to])
  if (bilanz.wert < 0) return mit(`${zugInWorten(antwort)} hält stand, und du verlierst Material.`)
  if (wehrtAb) return mit(abwehr.length > 2 ? `${gegner} kann das Matt auf mehrere Arten abwehren.` : `${gegner} wehrt das Matt ab: ${zugInWorten(antwort)}.`)
  return mit(`${gegner} antwortet ${zugInWorten(antwort)}. Dein Angriff kommt nicht durch.`)
}
