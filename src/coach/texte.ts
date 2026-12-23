// Lokale Coach-Texte: kurze Sätze aus berechneten Fakten und den Zahlen von Stockfish.
// Sie erscheinen sofort nach dem Zug und bleiben stehen, wenn kein KI-Text verfügbar ist.
import { Chess, type Color, type Move } from 'chess.js'
import { cpAusGewinn } from '../engine/gewinn'
import { findeUci, sanDeutsch, spieleUci } from '../game/notation'
import { SCHLECHT, type Bewertung, type Zugurteil } from './einstufung'
import { alsSatz, faktenSatz, zugFakten, type Fakt } from './fakten'
import { gepruefteFakten } from './folge'
import { hinweisGut, hinweisSchlecht } from './lernhinweis'
import { mattMitSchach } from './matt'
import { WERT, beute, materialbilanz, tauschText, tauschgewinn, type Bilanz } from './material'
import { nachteile } from './nachteile'
import { bauernAus, begriff, type Niveau } from './niveau'
import { DEN, gross, prozent, zuegeText } from './sprache'
import { folgenUnterschied, type Thema } from './vergleich'
import { verlustDurch } from './verlust'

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
  const danach = bilanz.wert > 0 ? `gewinnst du am Ende ${tauschText(bilanz.arten)}`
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
  const { saetze, hinweis, thema }: Schwaeche | (ReturnType<typeof gruendeGut> & { thema?: Thema }) = schlecht ? gruendeSchlecht(spiel, zug, urteil, vorzug ?? null) : gruendeGut(spiel, zug, urteil, fakten)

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
    besser: zeigeBesser ? { uci: urteil.bestzug as string, san: besterZug.zug.san, text: begruendungBesser(besterZug.zug, uci, alsSatz(fakten), urteil, vorzug, thema) } : null,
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

interface Schwaeche {
  saetze: string[]
  hinweis: string
  /** Der langfristige Unterschied, der schon genannt ist. Die Begründung des besseren Zugs wiederholt ihn nicht. */
  thema?: Thema
}

function gruendeSchlecht(spiel: Chess, zug: Move, urteil: Zugurteil, vorzug: Move | null): Schwaeche {
  const saetze: string[] = []
  const san = sanDeutsch(zug.san)
  const fen = spiel.fen()
  const verpasst = urteil.bewertung === 'verpasst'
  const antwort = zugMit(zug.after, urteil.folge[0])
  const antwortFakten = antwort ? gepruefteFakten(antwort.zug, urteil.folge.slice(1), zug, { gegnerZieht: true }) : []
  const mattDroht = urteil.mattNachher !== null && urteil.mattNachher < 0
  const mattVertan = !mattDroht && urteil.mattVorher !== null && urteil.mattVorher > 0 && !(urteil.mattNachher !== null && urteil.mattNachher > 0)
  // Wer matt wird, dem hilft keine Rechnung über Material.
  if (mattDroht) {
    const erster = antwort && sanDeutsch(antwort.zug.san)
    const saetze = urteil.mattNachher === -1 && erster ? [`Nach ${san} setzt ${erster} matt.`] : [`Nach ${san} kann der Gegner ${zuegeText(-urteil.mattNachher!)} matt setzen.`, ...(erster ? [`Er beginnt mit ${erster}.`] : [])]
    return { saetze, hinweis: hinweisSchlecht({ zug, mattDroht, mattVertan, nichtZurueck: false, verlust: null, nachteil: undefined, antwort: undefined, entgangen: false, kostet: false, thema: undefined }) }
  }

  const nichtZurueck = vorzug?.captured !== undefined && zug.to !== vorzug.to && urteil.bestzug?.slice(2, 4) === vorzug.to
  const { beste, gespielt, sicher } = bilanzen(fen, zug.lan, urteil, zug.color)
  // Was macht der Gegner daraus? Bei einer verpassten Chance zählt dagegen, was liegen blieb.
  const nennt = Boolean(antwort && !verpasst && antwortFakten[0] && antwortFakten[0].gewicht >= 20)
  const verlust = gespielt.wert < 0 ? verlustDurch(zug, urteil.folge, beste, nennt) : null
  // Bei einer verpassten Chance, oder wenn mehr liegen bleibt, als danach verloren geht, gehört das dazu.
  const liegtMehr = beste.wert >= (nichtZurueck ? 1 : 2) && (verpasst || beste.wert > -gespielt.wert)
  // Neben einem ausgelassenen Matt ist Material nebensächlich.
  const entgangen = mattVertan || (verlust && !liegtMehr) ? null
    : entgangenes({ beste, gespielt, sicher, nichtZurueck, erster: zugMit(fen, urteil.besteFolge[0])?.zug, folge: urteil.folge })
  // Kostet der Zug Material, ist das der Grund. Sonst liegt es oft an einem Verstoß gegen eine Grundregel.
  // Dass etwas schon angegriffen war, zählt nur, wenn der Gegner es auch wirklich nimmt.
  const genommen = schlagfelder(zug.after, urteil.folge)
  const nachteil = verpasst || verlust?.grund ? undefined
    : nachteile(spiel, zug).find((n) => (n.art === 'uebersehen' ? genommen.has(n.feld!) : !verlust && !entgangen))

  if (mattVertan) saetze.push(`Du konntest ${urteil.mattVorher === 1 ? 'sofort' : zuegeText(urteil.mattVorher!)} matt setzen. Nach ${san} geht das nicht mehr.`)
  else if (urteil.geschenk && !nichtZurueck) saetze.push(`Der letzte Zug des Gegners war ein Fehler. ${san} nutzt ihn nicht aus.`)
  if (nichtZurueck) {
    saetze.unshift(`Der Gegner hat gerade auf ${vorzug.to} geschlagen, und du schlägst nicht zurück.`)
    if (entgangen) saetze.push(entgangen)
  }
  // Den Angriff auf die Dame nicht zweimal nennen, wenn er auch die beste Antwort ist.
  else if (nachteil) saetze.push(nennt && nachteil.angriff?.lan === antwort?.zug.lan && nachteil.angriff ? nachteil.angriff.ohne : nachteil.text)
  // Schlägt der Gegner sofort etwas, erklärt das der Verlust schon.
  const darauf = nennt && !verlust?.grund
  if (darauf) {
    saetze.push(`Darauf ist ${sanDeutsch(antwort!.zug.san)} stark: Der Zug ${faktenSatz(antwortFakten)}.`)
  }
  // „Danach holt sich der Gegner …“ gehört direkt hinter „Darauf ist … stark“. Sonst steht vorn,
  // was liegen blieb. Ist nur noch für einen Satz Platz, ist das auch der wichtigere.
  const liegen = entgangen && !nichtZurueck ? [entgangen] : []
  const weg = verlust ? [verlust.text] : []
  const rest = darauf ? [...weg, ...liegen] : [...liegen, ...weg]
  saetze.push(...(saetze.length + rest.length > 3 && liegen.length > 0 ? liegen : rest).slice(0, 3 - saetze.length))
  const lang = entgangen || verlust || mattVertan ? undefined : folgenUnterschied(fen, urteil.besteFolge, [zug.lan, ...urteil.folge], zug.color)[0]
  const passt = lang && saetze.length < 3 ? lang : undefined
  if (passt) saetze.push(passt.dagegen)
  if (saetze.length < 2 && !verlust?.grund) saetze.push(`Deine Gewinnchance sinkt von ${prozent(urteil.gewinnVorher)} auf ${prozent(urteil.gewinnNachher)} Prozent.`)
  return {
    saetze, thema: passt?.thema,
    hinweis: hinweisSchlecht({ zug, mattDroht, mattVertan, nichtZurueck, verlust: (!entgangen && verlust?.grund) || null, nachteil, antwort: antwortFakten[0], entgangen: Boolean(entgangen), kostet: Boolean(verlust), thema: lang?.thema }),
  }
}

/** Alle Felder, auf denen der Gegner in den nächsten Zügen schlägt. */
function schlagfelder(fen: string, folge: string[]): Set<string> {
  const spiel = new Chess(fen)
  const felder = new Set<string>()
  for (const [i, uci] of folge.slice(0, 6).entries()) {
    const z = spieleUci(spiel, uci)
    if (!z) break
    if (i % 2 === 0 && z.captured) felder.add(z.to)
  }
  return felder
}

/** Warum der stärkste Zug besser ist als der gespielte. */
function begruendungBesser(beste: Move, gespielt: string, satzGespielt: string, urteil: Zugurteil, vorzug?: Move | null, gesagt?: Thema): string {
  if (urteil.mattVorher !== null && urteil.mattVorher > 0) {
    return beste.san.endsWith('#') ? 'Setzt sofort matt.' : `Führt ${zuegeText(urteil.mattVorher)} zum Matt.`
  }
  const fakten = gepruefteFakten(beste, urteil.besteFolge.slice(1), vorzug, { gewinn: urteil.gewinnVorher })
  const satz = alsSatz(fakten)
  const { beste: bilanz, gespielt: verloren } = bilanzen(beste.before, gespielt, urteil, beste.color)
  // Wer zurückschlägt, gewinnt nichts dazu, er gleicht aus.
  if (vorzug?.captured && beste.captured && beste.to === vorzug.to && bilanz.wert <= WERT[vorzug.captured]) return `${satz} So holst du dir das Material zurück.`
  if (bilanz.wert >= 1) return satz.toLowerCase().includes('gewinnt') ? satz : `${satz} Am Ende gewinnst du ${tauschText(bilanz.arten)}.`
  if (verloren.wert < 0 && bilanz.wert === 0) return `${satz} So verlierst du kein Material.`
  if (urteil.mattNachher !== null && urteil.mattNachher < 0) return `${satz} So kommt der Gegner nicht zum Matt.`
  // Ohne Materialgewinn zählt, was der Zug auf lange Sicht bringt.
  const lang = folgenUnterschied(beste.before, urteil.besteFolge, [gespielt, ...urteil.folge], beste.color).find((u) => u.thema !== gesagt)
  if (lang && !satz.toLowerCase().includes(lang.dafuer.toLowerCase())) return `${satz} Das ${lang.dafuer}.`
  if (RUHIG.has(fakten[0]?.art)) {
    const weiter = fortsetzung(beste, urteil.besteFolge.slice(1), fakten[0].art === 'vorbereitet')
    if (weiter) return `${satz} ${weiter}`
  }
  // Haben beide Züge denselben Zweck oder ist keiner zu erkennen, hilft nur die Zahl.
  return satz === satzGespielt || fakten[0]?.art === 'ruhig' ? `${satz} Stockfish sieht dich damit bei ${prozent(urteil.gewinnVorher)} statt ${prozent(urteil.gewinnNachher)} Prozent.` : satz
}

/**
 * Material am Ende der besten und der gespielten Zugfolge. Bricht eine Folge mitten in einem
 * Schlagabtausch ab, stimmt die Zählung nicht. Das fällt daran auf, dass Stockfish den Unterschied
 * viel kleiner sieht. Dann sagt der Coach lieber nichts über Material (`sicher` ist false).
 */
function bilanzen(fen: string, uci: string, urteil: Zugurteil, farbe: Color): { beste: Bilanz; gespielt: Bilanz; sicher: boolean } {
  const beste = materialbilanz(fen, urteil.besteFolge, farbe)
  const gespielt = materialbilanz(fen, [uci, ...urteil.folge], farbe)
  const mehr = beste.wert - gespielt.wert
  // Ganz am Rand steigt die Gewinnchance kaum noch, dort lässt sich nichts vergleichen.
  const messbar = urteil.gewinnVorher <= 96 && urteil.gewinnNachher >= 4
  // Ein oder zwei Bauern lassen sich eher ausgleichen als eine Figur.
  const noetig = mehr * (mehr > 2 ? 50 : 40)
  if (!messbar || mehr < 1 || cpAusGewinn(urteil.gewinnVorher) - cpAusGewinn(urteil.gewinnNachher) >= noetig) return { beste, gespielt, sicher: true }
  const nichts: Bilanz = { wert: 0, arten: { p: 0, n: 0, b: 0, r: 0, q: 0 } }
  return { beste: nichts, gespielt: nichts, sicher: false }
}

/** Material, das der beste Zug geholt hätte und der gespielte nicht. */
function entgangenes({ beste, gespielt, sicher, nichtZurueck, erster, folge }: {
  beste: Bilanz; gespielt: Bilanz; sicher: boolean; nichtZurueck: boolean
  /** Der beste Zug. */
  erster: Move | undefined
  /** Was auf den gespielten Zug folgt, der Gegner beginnt. */
  folge: string[]
}): string | null {
  // Steht eine Figur einfach da, zählt sie und nicht die Rechnung am Ende der Zugfolge.
  // Holst du sie in der gespielten Folge doch noch, entgeht sie dir nicht.
  const spaeter = erster && folge.some((uci, i) => i % 2 === 1 && uci.slice(2, 4) === erster.to)
  const figur = erster?.captured && !spaeter && WERT[erster.captured] - tauschgewinn(new Chess(erster.after), erster.to) >= 2 ? `${DEN[erster.captured]} auf ${erster.to}` : null
  if (!sicher) return nichtZurueck && figur ? `Damit lässt du dir ${figur} entgehen.` : null
  if (beste.wert - gespielt.wert < 1 || beste.wert < 1) return null
  if (nichtZurueck) return `Damit lässt du dir ${figur ?? tauschText(beste.arten)} entgehen.`
  if (gespielt.wert > 0) return `Am Ende gewinnst du nur ${tauschText(gespielt.arten)}. Mit dem besten Zug holst du ${tauschText(beste.arten)}.`
  return `Du lässt dir ${figur && beste.wert >= 2 ? figur : tauschText(beste.arten)} entgehen.`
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
