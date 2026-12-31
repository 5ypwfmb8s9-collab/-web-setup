// Fünf Übungsarten zu denselben Stellungen. Sie unterscheiden sich darin, was man selbst herausfinden muss.
// Mit jeder gelösten Stellung fallen Hilfen weg. Am Ende steht nur noch eine gewöhnliche Stellung auf dem Brett.
import { Chess, type Move, type Square } from 'chess.js'
import { DEIN, DEINEM, gross } from '../coach/sprache'
import { spieleUci, uciVon, zugInWorten } from '../game/notation'
import { mattMitSchach } from '../coach/matt'
import { gesucht, laesstSichAbwehren, loesungen, probe, rolle, uciIn, vorhabenBei, vorhabenVon, type Aufbauaufgabe, type Loesung, type Vorhaben, type Zugwert } from './aufgabe'
import { mattplaene, type Paar } from './bild'
import { abgewehrt, helferDa } from './denkfolge'
import { liegtZwischen } from './entstehung'
import { ER, warumScheitert, type Grund } from './wirkung'

/** Welche Figur fehlt? Wohin gehört sie? Was kommt zuerst? Droht jetzt Matt? Lohnt sich der Aufbau? */
export type Uebungsart = 'figur' | 'feld' | 'reihenfolge' | 'drohung' | 'lohnt'
export const UEBUNGEN: Uebungsart[] = ['figur', 'feld', 'reihenfolge', 'drohung', 'lohnt']
/** 1: Das Mattfeld ist markiert. 2: Man findet es selbst und beantwortet die Fragen. 3: nur noch die Stellung. */
export type Stufe = 1 | 2 | 3

/** Was man in einem Schritt tut. */
export type Schritt = 'droht' | 'mattfeld' | 'hilft' | 'fehlt' | 'zuerst' | 'lohnt' | 'zug' | 'matt' | 'abwehr'

/** Vier Dinge werden getrennt gemessen: die richtige Figur, ihr Feld, die Reihenfolge und der richtige Zeitpunkt. */
export type Koennen = 'figur' | 'feld' | 'folge' | 'zeit'
export const KOENNEN: Record<Koennen, string> = { figur: 'Richtige Figur', feld: 'Richtiges Feld', folge: 'Richtige Reihenfolge', zeit: 'Richtiger Zeitpunkt' }

/** Zu welcher der fünf Fragen ein Schritt gehört. */
export const FRAGE_ZU: Record<Schritt, number> = { droht: 0, mattfeld: 1, hilft: 2, fehlt: 3, zuerst: 3, lohnt: 3, zug: 3, matt: 1, abwehr: 4 }

export function ablauf(art: Uebungsart, stufe: Stufe, pruefung: boolean): Schritt[] {
  if (pruefung) return ['zug']
  const plaene: Record<Uebungsart, Schritt[][]> = {
    figur: [['hilft', 'fehlt', 'zug'], ['mattfeld', 'fehlt', 'zug', 'abwehr'], ['zug', 'abwehr']],
    feld: [['zug'], ['zug', 'abwehr'], ['zug']],
    reihenfolge: [['zuerst', 'zug'], ['droht', 'zuerst', 'zug'], ['zug']],
    drohung: [['zug', 'matt'], ['zug', 'matt'], ['zug', 'matt']],
    lohnt: [['lohnt', 'zug'], ['droht', 'lohnt', 'zug'], ['lohnt', 'zug']],
  }
  return plaene[art][stufe - 1]
}

/** Alle fünf Fragen der Reihe nach, für die Nachbesprechung einer eigenen Partie. Was die Stellung nicht hergibt, fällt weg. */
export function alleFragen(a: Aufbauaufgabe, fen: string): Schritt[] {
  const l = gesucht(a, fen, a.zuege)[0]
  if (!l) return a.klar ? ['droht', 'lohnt', 'zug'] : ['droht', 'zug']
  const figur: Schritt[] = a.art === 'reihe' ? ['zuerst'] : rolle(l) === 'dazu' ? ['fehlt'] : []
  return ['droht', 'mattfeld', ...(helferDa(fen, l).length > 0 ? ['hilft' as const] : []), ...figur, 'zug', 'abwehr']
}

/** Passt die Übung zu dieser Stellung? */
export function passt(a: Aufbauaufgabe, art: Uebungsart, fen: string): boolean {
  if (art === 'lohnt') return a.klar
  if (art === 'reihenfolge') return a.art === 'reihe'
  if (art === 'drohung') return a.art === 'zug' || a.art === 'reihe'
  if (a.art !== 'zug') return false
  const l = loesungen(fen, a.zuege)[0]
  if (!l) return false
  // „Welche Figur fehlt?“ geht nur, wenn eine schon hilft und eine andere dazukommt.
  return art === 'feld' || (rolle(l) === 'dazu' && helferDa(fen, l).length > 0)
}

// ---------- Die sechs Aufbauten ----------

export const AUFBAUTEN: Record<Paar, { name: string; idee: string; merke: string }> = {
  dl: { name: 'Dame und Läufer', idee: 'Der Läufer deckt aus der Ferne. Die Dame setzt matt.', merke: 'Erst eine freie Diagonale für den Läufer, dann kommt die Dame.' },
  dt: { name: 'Dame und Turm', idee: 'Der Turm deckt auf freier Bahn. Die Dame setzt matt.', merke: 'Erst eine freie Bahn für den Turm, dann kommt die Dame.' },
  ds: { name: 'Dame und Springer', idee: 'Der Springer deckt das Mattfeld. Die Dame setzt matt.', merke: 'Denk rückwärts: Von wo aus deckt dein Springer das Mattfeld?' },
  db: { name: 'Dame und Bauer', idee: 'Der Bauer deckt schräg vor sich. Die Dame setzt matt.', merke: 'Such das Feld, das dein Bauer deckt. Dorthin will die Dame.' },
  tl: { name: 'Turm und Läufer', idee: 'Der Läufer nimmt den Ausweg. Der Turm setzt am Rand matt.', merke: 'Erst sperrt der Läufer den Ausweg, dann kommt der Turm.' },
  ts: { name: 'Turm und Springer', idee: 'Der Springer sperrt die Ecke. Der Turm setzt daneben matt.', merke: 'Der Springer steht zwei Reihen und zwei Linien vom König entfernt.' },
}

export const MERKSAETZE = [
  'Stell dir zuerst vor, wo du mattsetzen möchtest.',
  'Suche das Mattfeld und dann den passenden Helfer.',
  'Gib jeder deiner Angriffsfiguren eine Aufgabe.',
  'Prüfe, was deine Figur nach dem Zug erreicht.',
  'Manchmal musst du zuerst einen Ausweg versperren.',
  'Prüfe immer die beste Antwort deines Gegners.',
  'Eine Mattdrohung ist noch kein sicheres Matt.',
]

// ---------- Fragen ----------

export const VORHABEN: Record<Vorhaben, string> = { angreifen: 'Jetzt angreifen', heranholen: 'Eine Figur heranholen', anders: 'Etwas anderes spielen' }
const REIHE: Vorhaben[] = ['angreifen', 'heranholen', 'anders']
export const vorhabenOptionen = REIHE.map((v) => VORHABEN[v])
export const vorhabenNr = (a: Aufbauaufgabe) => REIHE.indexOf(vorhabenBei(a.art))

/** Die Frage über dem Brettteil. Bei „zug“ hängt sie davon ab, was schon verraten ist. */
export function zugfrage(art: Uebungsart, stufe: Stufe, pruefung: boolean, l: Loesung | undefined, fen: string, schritt: number, vorhaben: Vorhaben): string {
  if (pruefung || stufe === 3) return schritt === 0 ? 'Was spielst du?' : 'Und wie geht es weiter?'
  if (art === 'lohnt') return vorhaben === 'angreifen' ? 'Greif an. Das Matt geht mit Schachs.' : vorhaben === 'heranholen' ? 'Welche Figur holst du, und wohin?' : 'Spiel einen Zug, der jetzt wichtiger ist.'
  if (art === 'reihenfolge' || art === 'drohung' || !l) return schritt === 0 ? (art === 'reihenfolge' ? 'Zieh sie auf ihr bestes Feld.' : 'Bring deine Figuren zusammen.') : 'Und jetzt? Bau weiter auf.'
  const figur = new Chess(fen).get(l.zug.from)!.type
  if (rolle(l) === 'dazu') return `Wohin gehört ${DEIN[figur]}?`
  // Wem steht sie im Weg? Nur wenn es auf dem Brett eindeutig ist, wird die Figur genannt.
  const gebremst = [l.plan.helfer, l.plan.geber].find((f) => f && liegtZwischen(l.zug.from, f.feld, l.plan.mattfeld))
  return gebremst ? `Mach ${DEINEM[gebremst.art]} den Weg frei.` : 'Mach den Weg für deine Figuren frei.'
}

// ---------- Tipps ----------

export interface Tipp {
  text: string
  felder: Square[]
  zug?: { von: Square; nach: Square }
}

/** Wonach man sucht, wenn die Figur selbst nicht zum Mattbild gehört. */
export const IDEE_OHNE = { weg: 'Was steht deinen eigenen Figuren im Weg?', anders: 'Was verhindert gerade deine Mattdrohung?' }

/** Erst die Idee, dann die Figur, dann der Zug. */
export function zugtipps(a: Aufbauaufgabe, fen: string, zuege: Zugwert[]): Tipp[] {
  const spiel = new Chess(fen)
  const l = gesucht(a, fen, zuege)[0]
  if (!l) {
    const bester = (a.art === 'sofort' ? mattfolge(fen)[0] : undefined) ?? spieleUci(new Chess(fen), zuege[0].uci)!
    const drohung = abgewehrt(fen, spiel.turn(), a.droht, zuege[0].folge)
    return [
      a.art === 'sofort' ? { text: 'Such ein Schach, nach dem der König kaum noch wegkommt.', felder: [] }
        : drohung ? { text: 'Schau zuerst, was dein Gegner droht.', felder: drohung.felder } : { text: 'Was kann dein Gegner gegen einen Angriff tun?', felder: [] },
      { text: `Es ist ${DEIN[bester.piece]} auf ${bester.from}.`, felder: [bester.from] },
      { text: `Spiel ${zugInWorten(bester)}.`, felder: [bester.from], zug: { von: bester.from, nach: bester.to } },
    ]
  }
  const da = helferDa(fen, l)[0]
  const figur = l.zug.piece
  const wie = rolle(l)
  const idee = l.weg.length > 1 ? 'Welche Figur steht noch zu weit entfernt?'
    : wie !== 'dazu' ? IDEE_OHNE[wie]
      : figur === 'q' ? 'Wo könnte deine Dame geschützt Schach geben?'
        : l.plan.geber.art === 'q' ? 'Welches Feld am König kannst du deiner Dame decken?'
          : 'Welchen Ausweg musst du dem König noch nehmen?'
  const zweiter = wie !== 'dazu' ? (wie === 'weg' ? `${gross(DEIN[figur])} auf ${l.zug.from} steht im Weg.` : `Es ist ${DEIN[figur]} auf ${l.zug.from}.`)
    : da ? `${gross(DEIN[figur])} auf ${l.zug.from} kann ${DEINEM[spiel.get(da)!.type]} helfen.` : `${gross(DEIN[figur])} auf ${l.zug.from} fehlt noch im Angriff.`
  return [
    { text: idee, felder: l.weg.length > 1 ? [] : [l.plan.mattfeld] },
    { text: zweiter, felder: [l.zug.from] },
    { text: `${gross(DEIN[figur])} gehört nach ${l.zug.to}. Dann ${l.weg.length > 1 ? 'geht es weiter' : `droht Matt auf ${l.plan.mattfeld}`}.`, felder: [l.zug.from], zug: { von: l.zug.from, nach: l.zug.to } },
  ]
}

// ---------- Ein Zug wird beurteilt ----------

export interface Urteil {
  /** `gut`: starker Zug, aber nicht der gesuchte. Er kostet nichts. */
  wert: 'richtig' | 'gut' | 'falsch'
  text: string
  grund?: Grund
  loesung?: Loesung
}

/** Nach jeder Antwort kommt sofort ein Matt. */
const immerMatt = (fen: string) => {
  const spiel = new Chess(fen)
  return spiel.moves({ verbose: true }).every((z) => new Chess(z.after).moves().some((m) => m.endsWith('#')))
}

/** `gewinnBester` und `zugwert` kommen aus den geprüften Zügen oder frisch von Stockfish. */
export function beurteileZug(a: Aufbauaufgabe, fen: string, zuege: Zugwert[], zug: Move, frisch: Zugwert | null, gegner: string): Urteil {
  const wert = uciIn(zuege, zug) ?? frisch
  if (!wert) return { wert: 'gut', text: 'Diesen Zug konnte Stockfish gerade nicht prüfen. Versuch einen anderen.' }
  const guete = probe(zuege, fen, wert)
  const schlecht = (): Urteil => {
    const grund = warumScheitert(zug, wert.folge, gegner)
    return { wert: 'falsch', text: grund.text, grund }
  }
  if (a.art === 'sofort') {
    if (/[+#]/.test(zug.san) && (zug.san.endsWith('#') || immerMatt(zug.after))) return { wert: 'richtig', text: 'Jetzt ist das Matt nicht mehr zu verhindern.' }
    if (guete === 'schlecht') return schlecht()
    return { wert: 'gut', text: `Guter Zug. Es geht aber schneller: mit einem ${/\+/.test(zug.san) ? 'anderen ' : ''}Schach.` }
  }
  if (guete === 'schlecht') return schlecht()
  if (a.art === 'anders') {
    if (vorhabenVon(zug) === 'angreifen') return { wert: 'gut', text: 'Spielbar. Aber dein Angriff kommt noch zu früh.' }
    const drohung = abgewehrt(fen, zug.color, a.droht, wert.folge)
    return { wert: 'richtig', text: !drohung ? 'Gut erkannt. Der Angriff wäre zu früh gekommen.' : drohung.art === 'matt' ? 'Gut erkannt. Du musstest zuerst deinen König schützen.' : 'Gut erkannt. Zuerst musst du dich um die Drohung kümmern.' }
  }
  const loesung = loesungen(fen, zuege.some((z) => z.uci === wert.uci) ? zuege : [...zuege, wert]).find((l) => l.wert.uci === wert.uci)
  if (guete === 'aufbau' && loesung) return { wert: 'richtig', text: nachText(loesung), loesung }
  return { wert: 'gut', text: 'Guter Zug. Es gibt hier auch einen schnelleren Aufbau.' }
}

/** Was mit dem Zug erreicht ist: aufgestellt, gedroht oder erzwungen. */
export function nachText(l: Loesung): string {
  if (l.weg.length > 1) return `${gross(DEIN[l.zug.piece])} steht jetzt richtig. ${ER(l.zug.piece)} hilft beim nächsten Schritt.`
  return laesstSichAbwehren(l.zug.after, l.plan) ? `Jetzt drohst du auf ${l.plan.mattfeld} matt.` : `Matt auf ${l.plan.mattfeld}, und nichts hilft mehr dagegen.`
}

export type Lernziel = 'aufstellen' | 'drohen' | 'erzwingen' | 'warten'
export const LERNZIEL: Record<Lernziel, string> = {
  aufstellen: 'Du hast deine Figur sinnvoll aufgestellt.',
  drohen: 'Du hast eine Mattdrohung aufgebaut.',
  erzwingen: 'Du hast das Matt erzwungen.',
  warten: 'Du hast richtig gewartet.',
}

export function lernziel(a: Aufbauaufgabe, letzter: Move): Lernziel {
  if (a.art === 'anders') return 'warten'
  if (a.art === 'sofort') return 'erzwingen'
  const plan = mattplaene(letzter.after, letzter.color)[0]
  return !plan ? 'aufstellen' : laesstSichAbwehren(letzter.after, plan) ? 'drohen' : 'erzwingen'
}

/** Das Matt in zwei Schachs, falls es eins gibt: für die Auflösung von „Jetzt angreifen“. */
export function mattfolge(fen: string, erstes = mattMitSchach(fen, 2)?.zug): Move[] {
  if (!erstes) return []
  const folge = [erstes]
  for (let n = 0; n < 2; n++) {
    const antwort = new Chess(folge.at(-1)!.after).moves({ verbose: true })[0]
    if (!antwort) break
    const matt = new Chess(antwort.after).moves({ verbose: true }).find((z) => z.san.endsWith('#'))
    if (!matt) break
    folge.push(antwort, matt)
  }
  return folge
}

/** Was man beim ersten eigenen Zug ohne Hilfe erkannt hat. */
export function erkannt(a: Aufbauaufgabe, fen: string, zug: Move, richtig: boolean): Partial<Record<Koennen, boolean>> {
  const alle = gesucht(a, fen, a.zuege)
  if (alle.length === 0) return { zeit: richtig }
  const zeit = vorhabenVon(zug) === 'heranholen'
  const figur = alle.some((l) => l.zug.from === zug.from)
  return { figur, ...(figur && { feld: alle.some((l) => uciVon(l.zug) === uciVon(zug)) }), zeit: richtig || zeit }
}
