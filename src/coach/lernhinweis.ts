// Was man aus einem Zug lernen kann. Der Hinweis gehört immer zu dem, was in der Stellung
// wirklich passiert ist: zum wichtigsten Fakt eines guten oder zum Grund eines schwachen Zuges.
import type { Move } from 'chess.js'
import type { Zugurteil } from './einstufung'
import type { Fakt, FaktArt } from './fakten'
import type { Nachteil } from './nachteile'
import type { Verlustgrund } from './verlust'
import type { Thema } from './vergleich'

/** Je Grund ein Merksatz oder mehrere, damit nicht in jeder Partie dieselben stehen. */
const GUT: Partial<Record<FaktArt, string[]>> = {
  gabel: ['Such nach Feldern, von denen eine Figur zwei Ziele zugleich angreift.'],
  fesselung: ['Eine gefesselte Figur kann nicht weg. Greif sie ein zweites Mal an.', 'Such nach Figuren, die auf einer Linie vor König oder Dame stehen.'],
  gewinnt: ['Ungedeckte Figuren sind Ziele. Such sie in jeder Stellung zuerst.', 'Schau dir in jeder Stellung zuerst alle Schlagzüge an.', 'Frag dich nach jedem Zug des Gegners: Was hat er damit ungedeckt gelassen?'],
  umwandlung: ['Ein Bauer kurz vor dem Ziel ist oft mehr wert als eine Figur.'],
  mattdrohung: ['Eine Mattdrohung zwingt den Gegner zu reagieren. Nutz die gewonnene Zeit.'],
  opfer: ['Ein Opfer lohnt sich, wenn der Gegner danach nur noch reagieren kann.', 'Rechne bei einem Opfer immer bis zu dem Punkt, an dem du etwas zurückbekommst.'],
  abzug: ['Prüf bei jedem Wegziehen, welche Figur dahinter frei wird.'],
  schach: ['Ein Schach ist gut, wenn es etwas erreicht. Überleg, was danach kommt.', 'Prüf Schachgebote zuerst: Der Gegner hat darauf nur wenige Antworten.'],
  rochade: ['Ein sicherer König gibt dir Zeit für den eigenen Angriff.', 'Rochiere früh. Danach stehen König und Turm beide besser.'],
  abwehr: ['Gegen Schach gibt es drei Wege: wegziehen, dazwischenstellen, schlagen. Vergleich immer alle.', 'Am besten ist eine Antwort auf Schach, die nebenbei etwas Eigenes erreicht.'],
  zurueck: ['Erst zurückschlagen, dann weiterplanen. So bleibt das Material im Gleichgewicht.', 'Hast du mehrere Figuren zum Zurückschlagen, frag dich, welche danach am besten steht.'],
  rettet: ['Erst schauen, was der Gegner angreift, dann den eigenen Plan verfolgen.', 'Muss eine Figur weg, such ihr ein Feld, auf dem sie selbst etwas bewirkt.'],
  deckt: ['Gedeckte Figuren halten zusammen. Zähl Angreifer und Verteidiger.', 'Deck angegriffene Figuren am liebsten mit einem Zug, der auch sonst nützlich ist.'],
  angriff: ['Ein Zug mit Drohung zählt doppelt: Der Gegner muss antworten, und du verbesserst dich.', 'Such Züge, die eine Figur verbessern und gleichzeitig etwas angreifen.'],
  linie: ['Türme gehören auf Linien, auf denen kein eigener Bauer steht.', 'Türme wirken erst auf offenen Linien. Such sie nach jedem Bauerntausch.'],
  aussenposten: ['Ein Springer steht am stärksten dort, wo ihn kein Bauer vertreiben kann.'],
  freibauer: ['Freibauern müssen laufen. Jeder Schritt bindet eine gegnerische Figur.', 'Stell deinen Turm hinter den Freibauern, dann schiebt er ihn nach vorn.'],
  entfesselt: ['Löse Fesselungen früh, bevor der Gegner die Figur ein zweites Mal angreift.'],
  koenig: ['Im Endspiel ist der König eine starke Figur. Bring ihn in die Mitte.'],
  verhindert: ['Ein guter Zug nimmt manchmal nur dem Gegner einen guten Zug weg.', 'Frag dich: Wohin wollen die Figuren des Gegners? Nimm ihnen diese Felder.'],
  zentrum: ['Wer die Mitte beherrscht, erreicht beide Flügel schneller.', 'Figuren in der Mitte haben die meisten Felder. Kämpf um d4, e4, d5 und e5.'],
  oeffnet: ['Frag dich bei jedem Bauernzug: Welche Figur bekommt dadurch Platz?'],
  fianchetto: ['Ein Läufer auf der langen Diagonale wirkt über das ganze Brett.'],
  luftloch: ['Ein Luftloch schützt vor dem Matt auf der Grundreihe.'],
  weicht: ['Wertvolle Figuren gehören auf Felder, auf denen sie niemand billig angreifen kann.'],
  mobilitaet: ['In ruhigen Stellungen: Such die Figur mit den wenigsten Feldern und stell sie besser.'],
  struktur: ['Schau bei jedem Tausch, welche Bauern danach schlechter stehen.'],
  druck: ['Erst fesseln, dann den Druck erhöhen: So gewinnst du gefesselte Figuren.'],
  koenigsangriff: ['Ein Königsangriff braucht mehrere Figuren. Bring eine nach der anderen in Stellung.'],
  raum: ['Mehr Raum heißt mehr Felder für deine Figuren. Achte darauf, was der Bauer zurücklässt.'],
  stuetzt: ['Zähl bei jeder umkämpften Figur mit: Wie viele greifen an, wie viele decken?'],
  rochadeweg: ['Plan die Rochade früh: Zuerst müssen Läufer und Springer das Feld räumen.'],
  sturm: ['Ein Bauernsturm lohnt sich, wenn dein eigener König auf der anderen Seite steht.'],
  schusslinie: ['Geh früh aus der Linie, auch wenn noch eine Figur dazwischensteht.'],
  schachschutz: ['Ein König aus der Schusslinie spart dir später Zeit, wenn es eng wird.'],
  vorbereitet: ['Plan zwei Züge voraus: erst vorbereiten, dann vorstoßen.'],
  unterwegs: ['Figuren brauchen oft zwei Züge bis zu ihrem besten Feld. Frag dich: Wo soll sie am Ende stehen?'],
  ruhig: ['Droht nichts, frag dich: Welche meiner Figuren steht am schlechtesten?'],
}

/** Ein Merksatz passend zum Grund. Dieselbe Stellung bekommt immer denselben. */
function merksatz(fakt: Fakt | undefined, zug: Move): string | null {
  const zugnummer = Number(zug.before.split(' ')[5])
  if (fakt?.art === 'entwicklung') return zugnummer <= 12 ? 'Bring in der Eröffnung mit jedem Zug eine neue Figur ins Spiel.' : 'Lass keine Figur auf ihrem Startfeld zurück. Dort hilft sie dir nicht.'
  if (fakt?.art === 'tausch') {
    if (fakt.text.startsWith('schlägt')) return 'Rechne nach jedem Schlagen weiter: Was holt sich der Gegner zurück?'
    return zug.piece === 'p' ? 'Überleg vor jedem Bauerntausch, welche Linien und Diagonalen er öffnet.' : 'Frag dich vor jedem Tausch: Welche der beiden Figuren steht besser?'
  }
  if (fakt?.art === 'gabel' && zug.piece === 'n') return 'Springer gabeln am besten: Sie greifen an, ohne selbst angegriffen zu werden.'
  const saetze = GUT[fakt?.art ?? 'ruhig'] ?? GUT.ruhig!
  return saetze[(zugnummer + zug.to.charCodeAt(0)) % saetze.length]
}

const NACHTEIL: Record<Nachteil['art'], string> = {
  uebersehen: 'Prüf vor jedem Zug: Ist eine deiner Figuren angegriffen und nicht genug gedeckt?',
  'dame-frueh': 'Erst Springer und Läufer ins Spiel bringen, dann die Dame.',
  'rochade-verloren': 'Rochiere früh. Ein Königszug kostet dich dieses Recht für die ganze Partie.',
  koenigsschutz: 'Zieh die Bauern vor deinem König nur, wenn es einen klaren Grund gibt.',
  zweimal: 'Zieh in der Eröffnung keine Figur zweimal, solange andere noch zu Hause stehen.',
  verstellt: 'Halt den Mittelbauern den Weg frei, damit auch die Läufer herauskommen.',
}

/** Eine Figur ist sofort weg. Der Merksatz gehört zu dem, was den Verlust möglich gemacht hat. */
const VERLUST: Record<Verlustgrund, string> = {
  selbst: 'Prüf vor dem Loslassen: Kann der Gegner das Feld schlagen, auf das du ziehst?',
  geschlagen: 'Zähl vor jedem Schlagen: Wer deckt das Feld, und was ist deine Figur wert?',
  uebersehen: 'Prüf vor jedem Zug: Ist eine deiner Figuren angegriffen und nicht genug gedeckt?',
  deckung: 'Bevor eine Figur wegzieht, frag dich: Was hat sie bisher gedeckt?',
  linie: 'Schau vor jedem Zug, welche Linie oder Diagonale du damit öffnest.',
  imweg: 'Achte darauf, dass deine Figuren sich nicht gegenseitig die Deckung nehmen.',
  direkt: 'Prüf vor dem Loslassen: Was kann der Gegner nach diesem Zug schlagen?',
}

const ANTWORT: Partial<Record<FaktArt, string>> = {
  zurueck: 'Zähl vor jedem Schlagen: Wer deckt das Feld, und was ist deine Figur wert?',
  gabel: 'Achte auf Felder, von denen der Gegner zwei deiner Figuren zugleich angreifen kann.',
  fesselung: 'Stell wertvolle Figuren nicht auf dieselbe Linie oder Diagonale hintereinander.',
  gewinnt: 'Prüf vor dem Loslassen: Was kann der Gegner nach diesem Zug schlagen?',
  tausch: 'Rechne einen Abtausch immer zu Ende: Wer schlägt zuletzt, und was bleibt übrig?',
  abzug: 'Schau auch, was hinter der Figur steht, die der Gegner wegziehen kann.',
  mattdrohung: 'Frag dich vor jedem Zug, wo dein König angreifbar ist.',
  schach: 'Prüf nach jedem deiner Züge, welche Schachs der Gegner geben kann.',
  opfer: 'Rechne auch die Schläge des Gegners durch, die wie ein Verlust aussehen.',
  angriff: 'Überleg vor dem Zug, ob der Gegner die Figur mit Tempogewinn vertreiben kann.',
  zentrum: 'Lass dem Gegner die Mitte nicht kampflos.',
}

const LANGFRISTIG: Record<Thema, string> = {
  koenig: 'Bring den König in Sicherheit, bevor sich die Mitte öffnet.',
  schild: 'Zieh die Bauern vor deinem König nur, wenn es einen klaren Grund gibt.',
  entwicklung: 'Zeit zählt: Bring erst alle Figuren ins Spiel, dann greif an.',
  bauern: 'Bauern können nicht zurück. Überleg, welche Felder und Nachbarn ein Bauernzug aufgibt.',
  freibauer: 'Schau bei jedem Bauerntausch, wer danach einen Freibauern hat.',
  zentrum: 'Wer die Mitte beherrscht, erreicht beide Flügel schneller.',
  aktivitaet: 'In ruhigen Stellungen: Such die Figur mit den wenigsten Feldern und stell sie besser.',
}

/** In der Eröffnung zählen Entwicklung, Mitte und Rochade mehr als eine beiläufige Drohung. */
const EROEFFNUNG: FaktArt[] = ['entwicklung', 'zentrum', 'rochade', 'angriff', 'verhindert']

export function hinweisGut(fakten: Fakt[], urteil: Zugurteil, zug: Move): string | null {
  const wichtig = urteil.theorie && fakten[0]?.art !== 'opfer' ? fakten.find((x) => EROEFFNUNG.includes(x.art)) : undefined
  return merksatz(wichtig ?? fakten[0], zug)
}

export function hinweisSchlecht({ zug, mattDroht, mattVertan, nichtZurueck, verlust, nachteil, antwort, entgangen, kostet, thema }: {
  zug: Move
  /** Nach dem Zug kann der Gegner matt setzen. */
  mattDroht: boolean
  /** Ein eigenes Matt ist verschwunden. */
  mattVertan: boolean
  /** Der Gegner hat geschlagen, und Zurückschlagen wäre der beste Zug gewesen. */
  nichtZurueck: boolean
  /** Der Gegner schlägt sofort etwas, und zwar aus diesem Grund. */
  verlust: Verlustgrund | null
  nachteil: Nachteil | undefined
  antwort: Fakt | undefined
  /** Material, das der beste Zug gewonnen hätte. */
  entgangen: boolean
  /** Der Zug verliert Material, aber erst nach mehreren Zügen. */
  kostet: boolean
  thema: Thema | undefined
}): string {
  if (mattDroht) return 'Frag dich vor jedem Zug zuerst: Welche Schachs kann der Gegner geben?'
  if (mattVertan) return 'Prüf in jeder Stellung zuerst alle Schachgebote. Matt geht vor Materialgewinn.'
  if (nichtZurueck) return 'Schlägt der Gegner etwas, prüf zuerst, ob du zurückschlagen kannst.'
  if (verlust) return VERLUST[verlust]
  if (nachteil) return NACHTEIL[nachteil.art]
  if (entgangen) return 'Prüf vor jedem Zug alle Schlagzüge, auch die unscheinbaren.'
  if (antwort && ANTWORT[antwort.art]) return ANTWORT[antwort.art]!
  if (kostet) return 'Rechne einen Zug weiter: Was ist die stärkste Antwort des Gegners, und was droht danach?'
  if (thema) return LANGFRISTIG[thema]
  return zug.piece === 'p'
    ? LANGFRISTIG.bauern
    : 'Such zu deinem ersten Einfall immer einen zweiten Zug und vergleich die beiden.'
}
