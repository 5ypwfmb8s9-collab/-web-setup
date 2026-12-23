// Lokale Coach-Texte: kurze Sätze aus berechneten Fakten und den Zahlen von Stockfish.
// Sie erscheinen sofort nach dem Zug und bleiben stehen, wenn kein KI-Text verfügbar ist.
import { Chess, type Color, type Move } from 'chess.js'
import { findeUci, sanDeutsch, spieleUci } from '../game/notation'
import { SCHLECHT, type Bewertung, type Zugurteil } from './einstufung'
import { alsSatz, faktenSatz, zugFakten, type Fakt } from './fakten'
import { gepruefteFakten } from './folge'
import { hinweisGut, hinweisSchlecht } from './lernhinweis'
import { mattMitSchach } from './matt'
import { WERT, beute, differenz, materialText, materialbilanz, tauschgewinn, umgekehrt } from './material'
import { nachteile } from './nachteile'
import { bauernAus, begriff, type Niveau } from './niveau'
import { DEN, gross, liste } from './sprache'
import { folgenUnterschied } from './vergleich'

export interface CoachText {
  /** Ein Satz, der die Bewertung einordnet. */
  einstieg: string
  /** Konkrete Gründe aus Stellung und Stockfish-Daten, höchstens drei kurze Sätze. */
  warum: string[]
  /** Der stärkere Zug mit Begründung. `san` ist die internationale Schreibweise für die Anzeige mit Figurenbild. */
  besser: { uci: string; san: string; text: string } | null
  /** Was man aus dem Zug lernen kann. */
  lernhinweis: string | null
}

const EINSTIEG: Record<Bewertung, string[]> = {
  brillant: ['Du hast einen außergewöhnlich starken Zug gefunden!'],
  stark: ['Sehr stark! Du hast eine wichtige Möglichkeit erkannt und genutzt.', 'Auf genau diesen Zug kam es an!'],
  bester: ['Perfekt gespielt!', 'Genau richtig!', 'Besser geht es hier nicht.'],
  ausgezeichnet: ['Fast genauso gut wie der beste Zug.', 'Sehr gut eingeschätzt!'],
  gut: ['Gut gespielt! Der Zug ist sinnvoll.', 'Ein solider Zug.'],
  theorie: ['Theoriezug! So spielen es auch die Profis.'],
  ungenau: ['Spielbar, aber es gab eine bessere Möglichkeit.'],
  fehler: ['Schade, das ist ein Fehler.'],
  verpasst: ['Hier war mehr drin.'],
  patzer: ['Ein schwerer Fehler.'],
  erzwungen: ['Hier hattest du kaum eine echte Wahl.'],
}

/** Immer derselbe Satz für dieselbe Stellung, aber nicht jedes Mal derselbe in einer Partie. */
function waehle(saetze: string[], schluessel: string): string {
  let h = 0
  for (let i = 0; i < schluessel.length; i++) h = (h * 31 + schluessel.charCodeAt(i)) % 100_003
  return saetze[h % saetze.length]
}

function einstiegZu(urteil: Zugurteil, fakten: Fakt[], schluessel: string, bisher: string | null | undefined): string {
  const ordentlich = ['bester', 'ausgezeichnet', 'gut'].includes(urteil.bewertung)
  // Wer auf Verlust steht, braucht kein „Perfekt gespielt!“.
  if (ordentlich && urteil.gewinnVorher < 6) return urteil.bewertung === 'bester' ? 'Der beste Zug in einer sehr schlechten Stellung.' : 'Viel zu retten gibt es hier nicht mehr.'
  if (ordentlich && urteil.bewertung !== 'bester' && urteil.gewinnNachher > 97) return 'Du bleibst auf Gewinnkurs.'
  if (urteil.bewertung === 'theorie') {
    if (!urteil.theorie || urteil.theorie === OHNE_NAMEN) return 'Theoriezug! Er steht im Eröffnungsbuch.'
    return urteil.theorie === bisher ? 'Theoriezug! Du bleibst in der bekannten Eröffnung.' : `Theoriezug! Die Eröffnung heißt ${urteil.theorie}.`
  }
  // Zurückschlagen ist richtig, aber keine Glanzleistung.
  if (urteil.bewertung === 'bester' && fakten[0]?.art === 'zurueck') return 'Genau richtig!'
  return waehle(EINSTIEG[urteil.bewertung], schluessel)
}

const OHNE_NAMEN = 'Eröffnungstheorie'
const prozent = (n: number) => `${Math.round(n)}`
const zuegeText = (n: number) => (n === 1 ? 'im nächsten Zug' : `in ${n} Zügen`)

function zugMit(fen: string, uci: string | undefined | null): { spiel: Chess; zug: Move } | null {
  if (!uci) return null
  const spiel = new Chess(fen)
  const zug = findeUci(spiel, uci)
  return zug ? { spiel, zug } : null
}

/** Warum ein Opfer funktioniert, belegt mit der Antwort von Stockfish. */
function opferSatz(zug: Move, urteil: Zugurteil): string {
  if (urteil.mattNachher && urteil.mattNachher > 0) return `Egal, was der Gegner antwortet: Du setzt spätestens ${zuegeText(urteil.mattNachher)} matt.`
  const angebot = beute(new Chess(zug.after), zug.color === 'w' ? 'b' : 'w').find((b) => b.figur !== 'p')
  const antwort = zugMit(zug.after, urteil.folge[0])
  if (!angebot || !antwort) return `Trotzdem liegt deine Gewinnchance bei ${prozent(urteil.gewinnNachher)} Prozent.`
  if (antwort.zug.to !== angebot.feld) {
    const wo = `${gross(DEN[angebot.figur])} auf ${angebot.feld}`
    const genommen = antwort.spiel.moves({ verbose: true }).filter((m) => m.to === angebot.feld)
    const matt = genommen.length > 0 && mattMitSchach(genommen.sort((a, b) => WERT[a.piece] - WERT[b.piece])[0].after)
    return matt
      ? `${wo} darf der Gegner nicht nehmen: Dann setzt du ${matt.in === 1 ? `mit ${sanDeutsch(matt.zug.san)} matt` : `in ${matt.in} Zügen matt, zuerst mit ${sanDeutsch(matt.zug.san)}`}.`
      : `${wo} sollte der Gegner nicht nehmen: Stockfish spielt lieber ${sanDeutsch(antwort.zug.san)}.`
  }
  const bilanz = materialbilanz(zug.before, [zug.lan, ...urteil.folge], zug.color)
  const danach = bilanz.wert > 0 ? `gewinnst du am Ende ${materialText(bilanz.arten)}`
    : bilanz.wert === 0 ? 'holst du dir das Material zurück'
      : `liegt deine Gewinnchance trotzdem bei ${prozent(urteil.gewinnNachher)} Prozent`
  return `Schlägt der Gegner ${DEN[angebot.figur]} auf ${angebot.feld}, ${danach}.`
}

/** Womit es nach einem ruhigen Zug weitergeht, wenn beide Seiten bestens spielen. */
function fortsetzung(zug: Move, folge: string[], bereitet: boolean): string | null {
  const antwort = zugMit(zug.after, folge[0])
  const naechster = antwort && zugMit(antwort.zug.after, folge[1])
  if (!naechster) return null
  const fakten = gepruefteFakten(naechster.zug, folge.slice(2), antwort.zug)
  if (!fakten[0] || ['ruhig', 'mobilitaet', 'zurueck', 'abwehr', 'rettet'].includes(fakten[0].art)) return null
  const san = sanDeutsch(naechster.zug.san)
  return bereitet ? `${san} ${faktenSatz(fakten, 1)}.` : `Danach ist ${san} dein nächstes Ziel: Der Zug ${faktenSatz(fakten, 1)}.`
}

const RUHIG = new Set(['ruhig', 'schachschutz', 'mobilitaet', 'raum', 'stuetzt', 'fianchetto', 'luftloch', 'schusslinie', 'vorbereitet'])

export interface Umstand {
  /** Der Zug davor, z. B. um Zurückschlagen zu erkennen. */
  vorzug?: Move | null
  /** Passt die Sprache an, siehe niveau.ts. */
  niveau?: Niveau
  /** Name der Eröffnung vor diesem Zug, damit er nicht bei jedem Zug wiederholt wird. */
  bisher?: string | null
}

/** Text zum eigenen Zug: Einordnung, Gründe, bessere Alternative und Lernhinweis. */
export function textZumZug(fenVorher: string, uci: string, urteil: Zugurteil, { vorzug, niveau = 'mittel', bisher }: Umstand = {}): CoachText {
  const eigener = zugMit(fenVorher, uci)
  if (!eigener) return { einstieg: EINSTIEG[urteil.bewertung][0], warum: [], besser: null, lernhinweis: null }
  const { spiel, zug } = eigener
  const san = sanDeutsch(zug.san)

  if (zug.san.endsWith('#')) return { einstieg: 'Partie gewonnen!', warum: [`${san} setzt matt.`], besser: null, lernhinweis: 'Prüf in jeder Stellung zuerst alle Schachgebote. So findest du auch das nächste Matt.' }

  const schlecht = SCHLECHT.includes(urteil.bewertung)
  const besterZug = urteil.bestzug && urteil.bestzug !== uci ? zugMit(fenVorher, urteil.bestzug) : null
  const fakten = gepruefteFakten(zug, urteil.folge, vorzug, { gewinn: urteil.gewinnNachher })
  const { saetze, hinweis } = schlecht ? gruendeSchlecht(spiel, zug, urteil, vorzug ?? null) : gruendeGut(spiel, zug, urteil, fakten)

  const erklaerung = saetze.length < 3 ? begriff(saetze, niveau) : null
  if (erklaerung) saetze.push(erklaerung)
  if (niveau === 'stark' && schlecht && saetze.length < 3 && !saetze.some((x) => x.startsWith('Deine Gewinnchance'))) {
    saetze.push(`Die Bewertung fällt von ${bauernAus(urteil.gewinnVorher)} auf ${bauernAus(urteil.gewinnNachher)}.`)
  }

  // Ein Matt im nächsten Zug auszulassen ist auch dann einen Hinweis wert, wenn die Partie gewonnen bleibt.
  const zeigeBesser = besterZug && (schlecht || urteil.verlust > 2 || urteil.mattVorher === 1)
  return {
    einstieg: einstiegZu(urteil, fakten, fenVorher + uci, bisher),
    warum: saetze,
    besser: zeigeBesser ? { uci: urteil.bestzug as string, san: besterZug.zug.san, text: begruendungBesser(besterZug.zug, uci, alsSatz(fakten), urteil, vorzug) } : null,
    lernhinweis: hinweis,
  }
}

function gruendeGut(spiel: Chess, zug: Move, urteil: Zugurteil, fakten: Fakt[]): { saetze: string[]; hinweis: string | null } {
  const saetze = [`${sanDeutsch(zug.san)} ${faktenSatz(fakten)}.`]
  const legale = spiel.moves().length
  if (urteil.bewertung === 'erzwungen') {
    saetze.push(legale === 1 ? 'Es war dein einziger erlaubter Zug.' : `Von ${legale} erlaubten Zügen hält nur dieser die Stellung.`)
    return { saetze, hinweis: legale === 1 ? 'Gibt es nur einen Zug, spiel ihn sofort und denk danach in Ruhe weiter.' : hinweisGut([{ art: 'abwehr', gewicht: 1, text: '' }], urteil, zug) }
  }
  if (fakten[0]?.art === 'opfer' || urteil.bewertung === 'brillant') saetze.push(opferSatz(zug, urteil))
  // Stockfish zählt den gespielten Zug mit. Danach fehlt also ein Zug weniger.
  else if (urteil.mattNachher && urteil.mattNachher > 1) saetze.push(`Danach kannst du ${zuegeText(urteil.mattNachher - 1)} matt setzen.`)
  if (urteil.bewertung === 'stark') {
    const zweiter = urteil.zweiter ? zugMit(spiel.fen(), urteil.zweiter.uci) : null
    saetze.push(zweiter
      ? `Jeder andere Zug ist deutlich schwächer: Nach ${sanDeutsch(zweiter.zug.san)} läge deine Gewinnchance nur bei ${prozent(urteil.zweiter!.gewinn)} Prozent.`
      : 'Jeder andere Zug wäre deutlich schwächer gewesen.')
  } else if (urteil.bewertung === 'theorie' && urteil.verlust > 5) {
    const nachteil = nachteile(spiel, zug)[0]
    saetze.push(nachteil ? `Bekannt ist aber nicht immer am besten. ${nachteil.text}` : urteil.gewinnNachher < 47 ? 'Der Zug ist gewagt: Stockfish sieht den Gegner danach leicht im Vorteil.' : 'Bekannt ist aber nicht immer am besten: Stockfish kennt hier einen stärkeren Zug.')
  } else if (RUHIG.has(fakten[0]?.art)) {
    const weiter = fortsetzung(zug, urteil.folge, fakten[0].art === 'vorbereitet')
    if (weiter) saetze.push(weiter)
  }
  return { saetze, hinweis: hinweisGut(fakten, urteil, zug) }
}

function gruendeSchlecht(spiel: Chess, zug: Move, urteil: Zugurteil, vorzug: Move | null): { saetze: string[]; hinweis: string } {
  const saetze: string[] = []
  const san = sanDeutsch(zug.san)
  const fen = spiel.fen()
  const verpasst = urteil.bewertung === 'verpasst'
  const antwort = zugMit(zug.after, urteil.folge[0])
  const antwortFakten = antwort ? gepruefteFakten(antwort.zug, urteil.folge.slice(1), zug, { gegnerZieht: true }) : []
  const mattDroht = urteil.mattNachher !== null && urteil.mattNachher < 0
  const mattVertan = !mattDroht && urteil.mattVorher !== null && urteil.mattVorher > 0 && !(urteil.mattNachher !== null && urteil.mattNachher > 0)
  if (mattDroht) saetze.push(`Nach ${san} kann der Gegner ${zuegeText(-urteil.mattNachher!)} matt setzen.`)
  if (verpasst && !mattVertan) saetze.push(`Der letzte Zug des Gegners war ein Fehler. ${san} nutzt ihn nicht aus.`)
  if (mattVertan) saetze.push(`Du konntest ${zuegeText(urteil.mattVorher!)} matt setzen. Nach ${san} geht das nicht mehr.`)

  const nichtZurueck = !mattDroht && vorzug?.captured !== undefined && zug.to !== vorzug.to && urteil.bestzug?.slice(2, 4) === vorzug.to
  const material = materialfolge(fen, zug.lan, urteil, zug.color, nichtZurueck)
  // Was macht der Gegner daraus? Bei einer verpassten Chance zählt dagegen, was liegen blieb.
  if (antwort && !verpasst && antwortFakten[0] && antwortFakten[0].gewicht >= 20) {
    const womit = antwort.zug.san.endsWith('#') ? `${sanDeutsch(antwort.zug.san)} setzt matt` : `Darauf ist ${sanDeutsch(antwort.zug.san)} stark: Der Zug ${faktenSatz(antwortFakten)}`
    if (!antwort.zug.san.endsWith('#')) saetze.push(`${womit}.`)
    else saetze[0] = `Nach ${san} setzt ${sanDeutsch(antwort.zug.san)} matt.`
  }
  // Kostet der Zug Material, ist das der Grund. Sonst liegt es oft an einem Verstoß gegen eine Grundregel.
  const nachteil = verpasst || mattDroht ? undefined : nachteile(spiel, zug).find((n) => !material || n.art === 'uebersehen')
  if (nichtZurueck) saetze.unshift(`Der Gegner hat gerade auf ${vorzug.to} geschlagen, und du schlägst nicht zurück.`)
  else if (nachteil && saetze.length < 3) saetze.unshift(nachteil.text)
  if (material && saetze.length < 3) saetze.push(material.text)
  const lang = material || mattDroht || mattVertan ? undefined : folgenUnterschied(fen, urteil.besteFolge, [zug.lan, ...urteil.folge], zug.color)[0]
  if (lang && saetze.length < 3) saetze.push(lang.dagegen)
  if (saetze.length < 2) saetze.push(`Deine Gewinnchance sinkt von ${prozent(urteil.gewinnVorher)} auf ${prozent(urteil.gewinnNachher)} Prozent.`)
  return { saetze, hinweis: hinweisSchlecht({ zug, mattDroht, mattVertan, nichtZurueck, nachteil, antwort: antwortFakten[0], entgangen: material?.art === 'entgangen', thema: lang?.thema }) }
}

/** Warum der stärkste Zug besser ist als der gespielte. */
function begruendungBesser(beste: Move, gespielt: string, satzGespielt: string, urteil: Zugurteil, vorzug?: Move | null): string {
  if (urteil.mattVorher !== null && urteil.mattVorher > 0) {
    return beste.san.endsWith('#') ? 'Setzt sofort matt.' : `Führt ${zuegeText(urteil.mattVorher)} zum Matt.`
  }
  const fakten = gepruefteFakten(beste, urteil.besteFolge.slice(1), vorzug, { gewinn: urteil.gewinnVorher })
  const satz = alsSatz(fakten)
  const bilanz = materialbilanz(beste.before, urteil.besteFolge, beste.color)
  // Wer zurückschlägt, gewinnt nichts dazu, er gleicht aus.
  if (vorzug?.captured && beste.captured && beste.to === vorzug.to && bilanz.wert <= WERT[vorzug.captured]) return `${satz} So holst du dir das Material zurück.`
  if (bilanz.wert >= 1) return satz.toLowerCase().includes('gewinnt') ? satz : `${satz} Am Ende gewinnst du ${materialText(bilanz.arten)}.`
  const verloren = materialbilanz(beste.before, [gespielt, ...urteil.folge], beste.color)
  if (verloren.wert < 0 && bilanz.wert === 0) return `${satz} So verlierst du kein Material.`
  if (urteil.mattNachher !== null && urteil.mattNachher < 0) return `${satz} So kommt der Gegner nicht zum Matt.`
  // Ohne Materialgewinn zählt, was der Zug auf lange Sicht bringt.
  const lang = folgenUnterschied(beste.before, urteil.besteFolge, [gespielt, ...urteil.folge], beste.color)[0]
  if (lang && !satz.toLowerCase().includes(lang.dafuer.toLowerCase())) return `${satz} Das ${lang.dafuer}.`
  if (RUHIG.has(fakten[0]?.art)) {
    const weiter = fortsetzung(beste, urteil.besteFolge.slice(1), fakten[0].art === 'vorbereitet')
    if (weiter) return `${satz} ${weiter}`
  }
  // Haben beide Züge denselben Zweck oder ist keiner zu erkennen, hilft nur die Zahl.
  return satz === satzGespielt || fakten[0]?.art === 'ruhig' ? `${satz} Stockfish sieht dich damit bei ${prozent(urteil.gewinnVorher)} statt ${prozent(urteil.gewinnNachher)} Prozent.` : satz
}

/** Die Züge des Gegners bis zu dem Schlag, der das Material kostet. null, wenn der Weg zu lang ist. */
function wegZumVerlust(fen: string, folge: string[], farbe: Color): string | null {
  const spiel = new Chess(fen)
  const zuege: string[] = []
  for (let i = 0; i < Math.min(folge.length, 7); i++) {
    const z = spieleUci(spiel, folge[i])
    if (!z) return null
    if (z.color === farbe) continue
    zuege.push(sanDeutsch(z.san))
    // Erst wenn auf dem Feld nichts mehr zurückzuholen ist, ist das Material wirklich weg.
    if (z.captured && tauschgewinn(new Chess(z.after), z.to) === 0 && materialbilanz(fen, folge.slice(0, i + 1), farbe).wert < 0) return zuege.length > 1 ? liste(zuege) : null
  }
  return null
}

function materialfolge(fen: string, uci: string, urteil: Zugurteil, farbe: Color, nichtZurueck: boolean): { art: 'verloren' | 'entgangen'; text: string } | null {
  const gespielt = materialbilanz(fen, [uci, ...urteil.folge], farbe)
  const beste = materialbilanz(fen, urteil.besteFolge, farbe)
  const verlust = differenz(beste, gespielt)
  if (verlust.wert < 1) return null
  if (gespielt.wert < 0) {
    const weg = wegZumVerlust(fen, [uci, ...urteil.folge], farbe)
    return { art: 'verloren', text: `Bei bestem Spiel des Gegners verlierst du ${materialText(umgekehrt(gespielt.arten))}${weg ? `: Er spielt ${weg}` : ''}.` }
  }
  if (gespielt.wert === 0) return { art: 'entgangen', text: nichtZurueck ? `Das kostet dich ${materialText(beste.arten)}.` : `Du lässt dir ${materialText(beste.arten)} entgehen.` }
  // Beide Züge gewinnen etwas, der beste mehr.
  return { art: 'entgangen', text: `Am Ende gewinnst du nur ${materialText(gespielt.arten)}. Mit dem besten Zug holst du ${materialText(beste.arten)}.` }
}

/** Reine Fakten zu einem Zug, den Stockfish nicht bewertet hat. */
export function faktenZumZug(fenVorher: string, uci: string, vorzug?: Move | null): string {
  const z = zugMit(fenVorher, uci)
  return z ? alsSatz(zugFakten(z.spiel, z.zug, vorzug)) : ''
}

/** Kurzer Satz zum Zug des Gegners. In der laufenden Partie verrät er die Widerlegung nicht. */
export function textZumGegnerzug(fenVorher: string, uci: string, urteil: Zugurteil | null, { vorzug, bisher }: Umstand = {}): string {
  const z = zugMit(fenVorher, uci)
  if (!z) return ''
  const schwach = urteil !== null && SCHLECHT.includes(urteil.bewertung)
  const satz = alsSatz(schwach ? zugFakten(z.spiel, z.zug, vorzug, true) : gepruefteFakten(z.zug, urteil?.folge ?? [], vorzug, { gegnerZieht: true, gewinn: urteil?.gewinnNachher }))
  if (!urteil) return satz
  if (urteil.bewertung === 'patzer') return `${satz} Das ist ein Patzer. Findest du den besten Zug dagegen?`
  if (urteil.bewertung === 'fehler') return `${satz} Das ist ein Fehler, den du ausnutzen kannst.`
  if (urteil.bewertung === 'verpasst') return `${satz} Damit lässt der Gegner eine große Chance aus.`
  if (urteil.theorie && urteil.theorie !== OHNE_NAMEN && urteil.theorie !== bisher) return `${satz} Die Eröffnung heißt ${urteil.theorie}.`
  return satz
}

/** Die Zahlen hinter der Bewertung, aus Sicht der Seite, die gezogen hat. */
export function zahlenText(urteil: Zugurteil, wessen: 'Deine' | 'Seine'): string {
  const [vorher, nachher] = [prozent(urteil.gewinnVorher), prozent(urteil.gewinnNachher)]
  return vorher === nachher ? `${wessen} Gewinnchance bleibt bei ${vorher} Prozent.` : `${wessen} Gewinnchance: ${vorher} Prozent vor dem Zug, ${nachher} Prozent danach.`
}

export interface GegnerAnalyse {
  /** Der stärkere Zug des Gegners. */
  besser: { uci: string; san: string; text: string } | null
  /** Deine beste Antwort auf einen schwachen Zug. */
  chance: { uci: string; san: string; text: string } | null
  /** Was man sich von diesem Zug abschauen kann. */
  lernhinweis: string | null
}

/** Für die Analyse nach der Partie: Was hätte der Gegner besser gespielt, und wie nutzt du seinen Fehler? */
export function analyseGegnerzug(fenVorher: string, uci: string, urteil: Zugurteil, vorzug?: Move | null): GegnerAnalyse {
  const schwach = SCHLECHT.includes(urteil.bewertung)
  const gespielt = zugMit(fenVorher, uci)
  const beste = urteil.bestzug && urteil.bestzug !== uci && (schwach || urteil.verlust > 2) ? zugMit(fenVorher, urteil.bestzug) : null
  const antwort = schwach && gespielt ? zugMit(gespielt.zug.after, urteil.folge[0]) : null
  const matt = urteil.mattNachher !== null && urteil.mattNachher < 0 ? -urteil.mattNachher : null
  return {
    lernhinweis: !gespielt ? null
      : schwach ? 'Frag dich nach jedem Zug des Gegners: Was hat er damit zugelassen?'
        : hinweisGut(gepruefteFakten(gespielt.zug, urteil.folge, vorzug), urteil, gespielt.zug),
    besser: beste && { uci: urteil.bestzug as string, san: beste.zug.san, text: alsSatz(gepruefteFakten(beste.zug, urteil.besteFolge.slice(1), vorzug, { gegnerZieht: true, gewinn: urteil.gewinnVorher })) },
    chance: antwort && gespielt && {
      uci: antwort.zug.lan, san: antwort.zug.san,
      text: matt && matt > 1 ? `Führt ${zuegeText(matt)} zum Matt.` : alsSatz(gepruefteFakten(antwort.zug, urteil.folge.slice(1), gespielt.zug)),
    },
  }
}
