// Lernmodus und Strategie-Training: Welcher Plan passt zu dieser Stellung? Richtig ist das Ziel, auf
// das die besten Varianten von Stockfish zusteuern. Falsch sind Ziele, denen keiner dieser Züge dient.
import { Chess, type Move } from 'chess.js'
import { tauschgewinn, WERT } from '../coach/material'
import { eigeneReihe, profil } from '../coach/profil'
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

/** Häufige Anfängerpläne, die in dieser Stellung nachweislich nicht passen. */
function irrwege(fen: string, varianten: Analysezeile[], richtig: ZielArt): Irrweg[] {
  const spiel = new Chess(fen)
  const ich = spiel.turn()
  const p = profil(fen)
  const s = p[ich]
  const g = p[ich === 'w' ? 'b' : 'w']
  const erste = varianten.flatMap((v) => ersterZug(fen, v) ?? [])
  const damen = (['w', 'b'] as const).every((f) => p.figuren.some((x) => x.art === 'q' && x.farbe === f))
  const tausch = (z: Move) => Boolean(z.captured && z.captured !== 'p' && WERT[z.captured] === WERT[z.piece] && tauschgewinn(new Chess(z.after), z.to) > 0)
  const frueh = p.phase === 'eroeffnung' && s.daheim.length >= 2
  const wege: (Irrweg | false)[] = [
    p.phase !== 'endspiel' && damen && {
      text: 'Den König nach vorn bringen',
      grund: 'Solange der Gegner Dame und Türme hat, gehört dein König hinter seine Bauern.',
    },
    frueh && g.angreifer.length === 0 && {
      text: 'Sofort mit der Dame angreifen',
      grund: 'Allein richtet die Dame nichts aus. Der Gegner greift sie an und entwickelt sich dabei.',
    },
    frueh && !erste.some((z) => z.piece === 'p' && 'ah'.includes(z.from[0])) && {
      text: 'Zuerst die Randbauern vorziehen',
      grund: 'Randbauern helfen weder im Zentrum noch bei der Entwicklung. In der Eröffnung kostet das Zeit.',
    },
    p.phase !== 'endspiel' && p.figuren.some((f) => f.art === 'n' && f.farbe === ich) && !erste.some((z) => z.piece === 'n' && 'ah'.includes(z.to[0])) && {
      text: 'Einen Springer an den Rand stellen',
      grund: 'Am Rand hat ein Springer höchstens vier Felder, in der Mitte acht.',
    },
    p.phase !== 'endspiel' && !s.koenigSicher && s.darfRochieren && richtig !== 'angriff' && !erste.some((z) => z.piece === 'k') && {
      text: 'Den König in der Mitte lassen und angreifen',
      grund: 'Solange dein König in der Mitte steht, trifft dich jeder Gegenschlag zuerst.',
    },
    s.koenigSicher && s.schild >= 2 && p.phase !== 'endspiel' && !erste.some((z) => z.piece === 'p' && Math.abs(z.from.charCodeAt(0) - s.koenig.charCodeAt(0)) <= 1) && {
      text: 'Die Bauern vor dem eigenen König vorziehen',
      grund: 'Diese Bauern schützen deinen König. Ziehst du sie vor, entstehen Lücken für den Angriff des Gegners.',
    },
    richtig === 'angriff' && damen && !erste.some((z) => z.piece === 'q' && z.captured === 'q') && {
      text: 'Die Damen tauschen',
      grund: 'Ohne Dame verliert dein Angriff seine stärkste Figur.',
    },
    gewinnVon(varianten[0]) < 45 && !erste.some(tausch) && {
      text: 'Möglichst viele Figuren tauschen',
      grund: 'Der Gegner steht besser. Mit jedem Tausch wird sein Vorteil leichter zu verwerten.',
    },
    p.phase === 'endspiel' && richtig !== 'koenigaktiv' && s.koenigSicher && !p.figuren.some((f) => f.art === 'q') && {
      text: 'Den König auf der Grundreihe lassen',
      grund: 'Ohne Damen droht ihm kaum noch Matt. Im Endspiel soll der König mitkämpfen.',
    },
    p.phase === 'endspiel' && s.bauern.length > 0 && s.frei.length === 0 && s.bauern.every((b) => eigeneReihe(b, ich) <= 5) && {
      text: 'Alle Bauern so schnell wie möglich vorziehen',
      grund: 'Vorgerückte Bauern ohne Deckung gehen verloren. Erst muss der König mitkommen.',
    },
  ]
  return wege.filter((w): w is Irrweg => w !== false).sort((a, b) => streuung(a.text + fen) - streuung(b.text + fen))
}

const ersterZug = (fen: string, v: Analysezeile): Move | null => (v.pv[0] ? spieleUci(new Chess(fen), v.pv[0]) : null)

const FRUEH: ZielArt[] = ['entwicklung', 'koenig', 'zentrum']

/** Warum ein anderes mögliches Ziel jetzt noch nicht dran ist. */
function nochNicht(fen: string, richtig: Ziel, anderes: Ziel): string {
  const ich = new Chess(fen).turn()
  const p = profil(fen)
  const zahl = p[ich === 'w' ? 'b' : 'w'].angreifer.length
  if (anderes.art === 'angriff' && zahl <= 2) return `Dafür ${zahl === 1 ? 'zielt erst eine deiner Figuren' : zahl === 0 ? 'zielt noch keine deiner Figuren' : 'zielen erst zwei deiner Figuren'} auf den König. Das reicht selten.`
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
  const andere: Irrweg[] = []
  for (const { ziel: z, stuetze } of ziele(fen, varianten)) {
    if (verwandt.has(z.art) || !FRAGBAR.includes(z.art) || stuetze > 0.1) continue
    verwandt.add(z.art)
    andere.push({ text: z.titel, grund: nochNicht(fen, ziel, z) })
  }
  const falsch = [...andere.slice(0, 1), ...irrwege(fen, varianten, ziel.art), ...andere.slice(1)].slice(0, 2)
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
