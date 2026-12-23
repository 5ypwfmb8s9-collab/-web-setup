// Lernmodus und Strategie-Training: Welcher Plan passt zu dieser Stellung? Richtig ist das Ziel, auf
// das die besten Varianten von Stockfish zusteuern. Falsch sind Ziele, denen keiner dieser Züge dient.
import { Chess, type Move } from 'chess.js'
import { tauschgewinn, vorsprung, WERT } from '../coach/material'
import { eigeneReihe, profil } from '../coach/profil'
import { folgezuege } from '../coach/folge'
import { kurs, ziele, type Ziel, type ZielArt } from '../coach/strategie'
import { gewinnVon } from '../engine/gewinn'
import type { Analysezeile } from '../engine/uci'
import { spieleUci, zugInWorten } from '../game/notation'
import { streuung, type Lernfrage } from './frage'

/** Der erste Tipp zu jedem Ziel: wohin man schauen soll. */
export const BLICK: Record<ZielArt, string> = {
  matt: 'Prüf jedes Schach. Führt eins davon zum Matt?',
  material: 'Prüf jeden Schlagzug: Was bekommst du, was nimmt der Gegner danach?',
  abwehr: 'Schau auf den letzten Zug des Gegners. Was greift er jetzt an?',
  entwicklung: 'Zähl, wie viele deiner Springer und Läufer noch auf ihrem Startfeld stehen.',
  koenig: 'Schau auf deinen König: Steht er schon hinter seinen Bauern?',
  angriff: 'Schau auf den gegnerischen König: Wie viele deiner Figuren zielen auf ihn, wie viele verteidigen ihn?',
  schwach: 'Such Bauern des Gegners, die kein anderer Bauer mehr decken kann.',
  freibauer: 'Such einen eigenen Bauern, dem kein gegnerischer Bauer mehr im Weg steht.',
  stoppen: 'Such Bauern des Gegners, die keiner deiner Bauern mehr aufhalten kann.',
  linie: 'Such eine Linie ohne eigenen Bauern. Wer gehört dorthin?',
  aussenposten: 'Such ein Feld im Lager des Gegners, von dem dich kein Bauer vertreiben kann.',
  figur: 'Geh deine Figuren einzeln durch: Welche hat die wenigsten guten Felder?',
  tauschen: 'Zähl das Material. Wer hat mehr, und wem hilft ein Tausch?',
  abtausch: 'Vergleich deine Figuren mit denen des Gegners. Welche arbeitet besser?',
  koenigaktiv: 'Es droht kaum noch Matt. Welche deiner Figuren wird dadurch stark?',
  zentrum: 'Schau auf die vier Felder in der Mitte. Wer hat dort mehr Einfluss?',
  oeffnen: 'Such einen Bauernzug, der einen Bauern des Gegners angreift.',
  raum: 'Auf welcher Seite kannst du ungestört mit Bauern vorrücken?',
  halten: 'Zähl das Material. Was hilft, wenn der Gegner mehr hat?',
  ruhig: 'Such die Figur, die am wenigsten tut.',
}

/** Ziele, nach denen es sich zu fragen lohnt. */
const FRAGBAR: ZielArt[] = ['entwicklung', 'koenig', 'angriff', 'schwach', 'freibauer', 'stoppen', 'linie', 'aussenposten', 'figur', 'tauschen', 'abtausch', 'koenigaktiv', 'zentrum', 'oeffnen']

interface Irrweg {
  text: string
  grund: string
}

/** Vorhaben, die in dieser Stellung nachweislich nicht passen. */
interface Irrwege {
  /** Pläne, denen die Voraussetzung fehlt. Wer hinsieht, erkennt es auf dem Brett. */
  grundlos: Irrweg[]
  /** Häufige Fehler von Anfängern. */
  fehler: Irrweg[]
}

function irrwege(fen: string, varianten: Analysezeile[], richtig: ZielArt, verfolgt: Set<ZielArt>): Irrwege {
  const spiel = new Chess(fen)
  const ich = spiel.turn()
  const p = profil(fen)
  const s = p[ich]
  const g = p[ich === 'w' ? 'b' : 'w']
  const erste = varianten.flatMap((v) => ersterZug(fen, v) ?? [])
  const endspiel = p.phase === 'endspiel'
  const hat = (art: string, farbe = ich) => p.figuren.some((f) => f.art === art && f.farbe === farbe)
  const damen = hat('q', 'w') && hat('q', 'b')
  const keineDamen = !hat('q', 'w') && !hat('q', 'b')
  const tausch = (z: Move) => Boolean(z.captured && z.captured !== 'p' && WERT[z.captured] === WERT[z.piece] && tauschgewinn(new Chess(z.after), z.to) > 0)
  // Was Stockfish im weiteren Verlauf selbst tut, darf hier nicht als falsch gelten.
  const verlauf = varianten.map((v) => folgezuege(fen, v.pv, 10).map((f) => f.zug))
  const damenGehen = verlauf.some((zuege) => zuege.some((z) => z.captured === 'q'))
  const tauscht = erste.some(tausch) || verlauf.some((zuege) => zuege.filter((z) => z.captured && z.captured !== 'p').length >= 2)
  const frueh = p.phase === 'eroeffnung' && s.daheim.length >= 2
  const zieht = (passt: (z: Move) => boolean) => erste.some(passt)

  const grundlos: (Irrweg & { art: ZielArt; gilt: boolean })[] = [
    {
      art: 'freibauer', gilt: s.bauern.length > 0 && s.frei.length === 0,
      text: 'Einen Freibauern nach vorn bringen',
      grund: 'Du hast noch keinen Freibauern. Jeden deiner Bauern kann ein gegnerischer Bauer aufhalten.',
    },
    {
      art: 'stoppen', gilt: g.bauern.length > 0 && g.frei.length === 0,
      text: 'Einen Freibauern des Gegners aufhalten',
      grund: 'Der Gegner hat keinen Freibauern. Jeden seiner Bauern kann einer von deinen aufhalten.',
    },
    {
      art: 'schwach', gilt: g.bauern.length > 0 && g.isoliert.length === 0 && g.rueckstaendig.length === 0,
      text: 'Einen schwachen Bauern angreifen',
      grund: 'Der Gegner hat gerade keinen. Jeder seiner Bauern hat einen Nachbarn, der ihn decken kann.',
    },
    {
      art: 'entwicklung', gilt: !endspiel && s.daheim.length === 0 && (hat('n') || hat('b')),
      text: 'Alle Figuren ins Spiel bringen',
      grund: 'Das ist schon geschafft: Keiner deiner Springer und Läufer steht noch auf seinem Startfeld.',
    },
    {
      art: 'koenig', gilt: !endspiel && s.koenigSicher && !s.darfRochieren,
      text: 'Den König in Sicherheit bringen',
      grund: 'Das ist schon geschafft: Dein König hat die Mitte verlassen.',
    },
    {
      art: 'koenig', gilt: endspiel && keineDamen && !s.koenigSicher,
      text: 'Den König in Sicherheit bringen',
      grund: 'Ohne Damen droht ihm kaum noch Matt. Im Endspiel soll der König mitkämpfen.',
    },
    {
      art: 'linie', gilt: hat('r') && p.offeneLinien.length === 0,
      text: 'Einen Turm auf eine offene Linie stellen',
      grund: 'Noch gibt es keine offene Linie. Auf jeder steht mindestens ein Bauer.',
    },
    {
      art: 'angriff', gilt: hat('q') && g.koenigSicher && g.angreifer.length === 0,
      text: 'Den König angreifen',
      grund: 'Noch zielt keine deiner Figuren auf ihn. Ein Angriff braucht dort mehr Angreifer als Verteidiger.',
    },
    {
      art: 'tauschen', gilt: vorsprung(fen, ich).wert <= 0 && !tauscht && !damenGehen,
      text: 'Figuren tauschen und den Vorsprung nutzen',
      grund: 'Du hast keinen Vorsprung beim Material. Ein Tausch bringt dich deshalb nicht weiter.',
    },
  ]

  const fehler: (Irrweg & { gilt: boolean })[] = [
    {
      gilt: !endspiel && damen,
      text: 'Den König nach vorn bringen',
      grund: 'Solange der Gegner Dame und Türme hat, gehört dein König hinter seine Bauern.',
    },
    {
      gilt: frueh && g.angreifer.length === 0,
      text: 'Sofort mit der Dame angreifen',
      grund: 'Allein richtet die Dame nichts aus. Der Gegner greift sie an und entwickelt sich dabei.',
    },
    {
      gilt: frueh && !zieht((z) => z.piece === 'p' && 'ah'.includes(z.from[0])),
      text: 'Zuerst die Randbauern vorziehen',
      grund: 'Randbauern helfen weder im Zentrum noch bei der Entwicklung. In der Eröffnung kostet das Zeit.',
    },
    {
      gilt: !endspiel && hat('n') && !zieht((z) => z.piece === 'n' && 'ah'.includes(z.to[0])),
      text: 'Einen Springer an den Rand stellen',
      grund: 'Am Rand hat ein Springer höchstens vier Felder, in der Mitte acht.',
    },
    {
      gilt: !endspiel && !s.koenigSicher && s.darfRochieren && richtig !== 'angriff' && !zieht((z) => z.piece === 'k'),
      text: 'Den König in der Mitte lassen und angreifen',
      grund: 'Solange dein König in der Mitte steht, trifft dich jeder Gegenschlag zuerst.',
    },
    {
      gilt: !endspiel && s.koenigSicher && s.schild >= 2 && !zieht((z) => z.piece === 'p' && Math.abs(z.from.charCodeAt(0) - s.koenig.charCodeAt(0)) <= 1),
      text: 'Die Bauern vor dem eigenen König vorziehen',
      grund: 'Diese Bauern schützen deinen König. Ziehst du sie vor, entstehen Lücken für den Angriff des Gegners.',
    },
    {
      gilt: richtig === 'angriff' && damen && !damenGehen,
      text: 'Die Damen tauschen',
      grund: 'Ohne Dame verliert dein Angriff seine stärkste Figur.',
    },
    {
      gilt: gewinnVon(varianten[0]) < 45 && !tauscht,
      text: 'Möglichst viele Figuren tauschen',
      grund: 'Der Gegner steht besser. Mit jedem Tausch wird sein Vorteil leichter zu verwerten.',
    },
    {
      gilt: endspiel && richtig !== 'koenigaktiv' && s.koenigSicher && keineDamen,
      text: 'Den König auf der Grundreihe lassen',
      grund: 'Ohne Damen droht ihm kaum noch Matt. Im Endspiel soll der König mitkämpfen.',
    },
    {
      gilt: endspiel && s.bauern.length > 0 && s.frei.length === 0 && s.bauern.every((b) => eigeneReihe(b, ich) <= 5),
      text: 'Alle Bauern so schnell wie möglich vorziehen',
      grund: 'Vorgerückte Bauern ohne Deckung gehen verloren. Erst muss der König mitkommen.',
    },
  ]
  const gemischt = <T extends Irrweg>(x: T[]) => x.sort((a, b) => streuung(a.text + fen) - streuung(b.text + fen)).map(({ text, grund }) => ({ text, grund }))
  return { grundlos: gemischt(grundlos.filter((w) => w.gilt && !verfolgt.has(w.art))), fehler: gemischt(fehler.filter((w) => w.gilt)) }
}

const ersterZug = (fen: string, v: Analysezeile): Move | null => (v.pv[0] ? spieleUci(new Chess(fen), v.pv[0]) : null)

const FRUEH: ZielArt[] = ['entwicklung', 'koenig', 'zentrum']

/** Warum ein anderes mögliches Ziel jetzt noch nicht dran ist. */
function nochNicht(fen: string, richtig: Ziel, anderes: Ziel): string {
  const ich = new Chess(fen).turn()
  const p = profil(fen)
  const zahl = p[ich === 'w' ? 'b' : 'w'].angreifer.length
  if (anderes.art === 'angriff' && zahl === 0) return 'Noch zielt keine deiner Figuren auf ihn. Ein Angriff braucht dort mehr Angreifer als Verteidiger.'
  if (anderes.art === 'angriff' && zahl <= 2) return `Dafür ${zahl === 1 ? 'zielt erst eine deiner Figuren' : 'zielen erst zwei deiner Figuren'} auf den König. Das reicht selten.`
  if (richtig.art === 'entwicklung' && !FRUEH.includes(anderes.art)) return 'Das lohnt sich erst, wenn alle Figuren im Spiel sind.'
  if (richtig.art === 'koenig' && !FRUEH.includes(anderes.art)) return 'Das lohnt sich erst, wenn dein König sicher steht.'
  if ((richtig.art === 'freibauer' || richtig.art === 'stoppen') && /(zwei|drei|nur ein|noch ein) Feld/.test(richtig.warum)) return 'Ein Bauer so kurz vor der Umwandlung ist wichtiger.'
  return 'Möglich wäre das, aber keiner der besten Züge von Stockfish zielt darauf.'
}

/** Diese Ziele hängen so eng zusammen, dass beide Antworten stimmen könnten. */
const VERWANDT: ZielArt[][] = [['entwicklung', 'koenig'], ['schwach', 'linie'], ['aussenposten', 'figur'], ['oeffnen', 'zentrum', 'linie'], ['figur', 'entwicklung'], ['tauschen', 'abtausch']]

/** Die drei Antworten zu einem Ziel. null, wenn sich keine zwei eindeutig falschen finden. */
export function antworten(fen: string, varianten: Analysezeile[], ziel: Ziel): Pick<Lernfrage, 'optionen' | 'richtig' | 'irrtum'> | null {
  const verwandt = new Set<ZielArt>([ziel.art, ...VERWANDT.filter((v) => v.includes(ziel.art)).flat()])
  const moeglich = ziele(fen, varianten)
  const verfolgt = new Set([...verwandt, ...moeglich.filter((z) => z.stuetze > 0.1).map((z) => z.ziel.art)])
  const andere: Irrweg[] = []
  for (const { ziel: z, stuetze } of moeglich) {
    if (verwandt.has(z.art) || !FRAGBAR.includes(z.art) || stuetze > 0.1) continue
    verwandt.add(z.art)
    andere.push({ text: z.titel, grund: nochNicht(fen, ziel, z) })
  }
  const { grundlos, fehler } = irrwege(fen, varianten, ziel.art, verfolgt)
  // Am lehrreichsten ist ein Plan, der möglich wäre, neben einem, dem die Grundlage fehlt. Ein typischer
  // Fehler kommt seltener vor, denn wer ihn einmal kennt, muss nicht mehr aufs Brett schauen.
  const vorrat = [...andere.slice(0, 1), ...(streuung(fen) % 4 === 0 ? fehler.slice(0, 1) : []), ...grundlos, ...andere.slice(1), ...fehler]
  const falsch = vorrat.filter((w, i) => vorrat.findIndex((x) => x.text === w.text) === i).slice(0, 2)
  if (falsch.length < 2) return null
  const richtig = streuung(fen) % 3
  const alle = [...falsch]
  alle.splice(richtig, 0, { text: ziel.titel, grund: '' })
  return { optionen: alle.map((x) => x.text), richtig, irrtum: alle.map((x) => x.grund) }
}

/** Die Frage nach dem Plan. null, wenn gerade etwas anderes drängt oder kein klares Ziel da ist. */
export function erzeugePlanfrage(fen: string, varianten: Analysezeile[], vorzug: Move | null = null): Lernfrage | null {
  const k = kurs(fen, varianten, vorzug)
  if (!k?.ziel || k.zuerst || !FRAGBAR.includes(k.ziel.art)) return null
  const { ziel } = k
  // Nur wenn schon der beste Zug diesem Ziel dient, ist die Antwort auf dem Brett zu sehen.
  if (!ziele(fen, varianten).find((z) => z.ziel.id === ziel.id)?.gleich) return null
  const wahl = antworten(fen, varianten, ziel)
  const zug = ersterZug(fen, varianten[0])
  if (!wahl || !zug) return null
  return {
    art: 'plan',
    frage: 'Welcher Plan passt jetzt am besten?',
    ...wahl,
    erklaerung: `${ziel.titel}: ${ziel.warum} Der beste Zug dafür: ${zugInWorten(zug)}.`,
    tipps: [BLICK[ziel.art], `Der beste Zug ist hier: ${zugInWorten(zug)}. Wozu könnte er gut sein?`, `Es ist: ${ziel.titel}.`],
  }
}
