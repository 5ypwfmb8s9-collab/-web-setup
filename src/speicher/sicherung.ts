// Der ganze Fortschritt als Datei, zum Aufheben und zum Umziehen auf ein anderes Gerät oder aus Safari
// in die App. Beim Einspielen kommt nur etwas dazu, nichts wird ersetzt. Der Claude-Schlüssel und die
// Vorlieben bleiben draußen.
import type { Zugwert } from '../aufbau/aufgabe'
import { amZugWaere } from '../aufbau/bild'
import type { EigenerAufbau } from '../aufbau/eigene'
import type { Aktivitaet } from '../fortschritt/statistik'
import type { Zugurteil } from '../coach/einstufung'
import { andere } from '../coach/profil'
import { Chess } from 'chess.js'
import type { Leistung } from '../analyse/elo'
import { ZUG_SYMBOLE } from '../coach/symbole'
import { MUSTER, type Eigenfehler } from '../fehler/gedaechtnis'
import { spieleUci } from '../game/notation'
import { ANZAHL } from '../level/welten'
import { aktivitaeten, ergaenzeAktivitaeten } from './aktivitaeten'
import { stelleSicher } from './dauerhaft'
import { einstellung, setzeEinstellung, type Einstellungen } from './einstellungen'
import { allePartien, partieMerken, type GespeichertePartie } from './partien'
import { vereine } from './vereinen'

const KENNUNG = 'zentrum-sicherung'
const FASSUNG = 1
/** Aus diesen Einstellungen besteht der Fortschritt. Eine laufende Partie gehört nicht in eine Sicherung. */
const NAMEN = ['lektionen', 'eroeffnungen', 'lieblinge', 'eigeneFehler', 'eigeneAufbauten', 'sturm', 'taktikWertung', 'level'] as const satisfies readonly (keyof Einstellungen)[]

export interface Umfang {
  uebungen: number
  partien: number
  lektionsaufgaben: number
  sterne: number
  /** Irgendetwas ist jetzt anders als vorher, auch wenn es keine Zahl dafür gibt, etwa ein Rekord. */
  geaendert: boolean
}

/** Alle Partien, aber nur, wenn auch der übrige Fortschritt vollständig gelesen ist. */
const vollstaendig = async () => ((await stelleSicher()) ? allePartien().catch(() => null) : null)

/** null: Die Datenbank antwortet nicht. Eine Sicherung mit Lücken wäre schlimmer als keine. */
export async function erstelleSicherung(): Promise<string | null> {
  const partien = await vollstaendig()
  if (!partien) return null
  return JSON.stringify({
    art: KENNUNG, fassung: FASSUNG, datum: new Date().toISOString(),
    einstellungen: Object.fromEntries(NAMEN.map((n) => [n, einstellung(n)])),
    aktivitaeten: aktivitaeten().map((a) => ({ ...a, id: undefined })),
    partien,
  })
}

// ---------- Prüfen ----------
// Die Datei kann von überall kommen. Übernommen wird nur, was genau so aussieht wie erwartet.
type Objekt = Record<string, unknown>
const istObjekt = (w: unknown): w is Objekt => typeof w === 'object' && w !== null && !Array.isArray(w)
const istText = (w: unknown): w is string => typeof w === 'string' && w.length < 20_000
const istZahl = (w: unknown): w is number => typeof w === 'number' && Number.isFinite(w) && w >= 0
const istZeit = (w: unknown): w is string => istText(w) && !Number.isNaN(Date.parse(w))
const liste = (w: unknown): unknown[] => (Array.isArray(w) ? w : [])
const texte = (w: unknown) => liste(w).filter(istText)
const UCI = /^[a-h][1-8][a-h][1-8][qrbn]?$/
const ARTEN = new Set(['taktik', 'strategie', 'lektion', 'analyse', 'sturm', 'aufbau'])

function alsAktivitaet(w: unknown): Omit<Aktivitaet, 'id'> | null {
  if (!istObjekt(w) || !istZeit(w.zeit) || !ARTEN.has(w.typ as string) || !istText(w.thema) || typeof w.richtig !== 'boolean') return null
  const a: Omit<Aktivitaet, 'id'> = { zeit: new Date(w.zeit).toISOString(), typ: w.typ as Aktivitaet['typ'], thema: w.thema, richtig: w.richtig }
  if (Array.isArray(w.themen)) a.themen = texte(w.themen)
  if (istText(w.raetselId)) a.raetselId = w.raetselId
  for (const n of ['aufgabenWertung', 'wertung', 'punkte'] as const) if (istZahl(w[n])) a[n] = w[n]
  for (const n of ['hilfe', 'wiederholt', 'plan', 'figur', 'zielfeld', 'folge', 'zeitpunkt'] as const) if (typeof w[n] === 'boolean') a[n] = w[n]
  return a
}

/** Verlust und Gewicht passen nur zusammen, wenn kein Zug mehr als voll zählt und mehr als die ganze Gewinnchance kostet. Beide sind gerundet. */
const istSumme = (w: unknown): w is Leistung => istObjekt(w) && istZahl(w.verlust) && istZahl(w.gewicht) && istZahl(w.zuege) && w.gewicht <= w.zuege && w.verlust <= w.gewicht * 110 + 1
const nurSumme = ({ verlust, gewicht, zuege }: Leistung) => ({ verlust, gewicht, zuege })

function alsPartie(w: unknown): GespeichertePartie | null {
  if (!istObjekt(w) || !istText(w.id) || !istZeit(w.datum) || !istText(w.stufe) || !istText(w.pgn)) return null
  const uci = liste(w.uci)
  if (uci.length === 0 || !uci.every((z): z is string => istText(z) && UCI.test(z))) return null
  const p: GespeichertePartie = { id: w.id, datum: w.datum, stufe: w.stufe, pgn: w.pgn, uci }
  if (istZahl(w.vorgabe)) p.vorgabe = w.vorgabe
  if (w.farbe === 'w' || w.farbe === 'b') p.farbe = w.farbe
  if (w.ergebnis === 'sieg' || w.ergebnis === 'niederlage' || w.ergebnis === 'remis') p.ergebnis = w.ergebnis
  if (istText(w.text)) p.text = w.text
  // Bei welchen Zügen der Coach geholfen hat, steht nur hier. Nachrechnen ließe sich die Elo also nicht.
  if (istSumme(w.leistung)) p.leistung = { ...nurSumme(w.leistung), ...(istSumme(w.leistung.alle) && { alle: nurSumme(w.leistung.alle) }) }
  // Die Auswertung lässt sich jederzeit neu berechnen und wird deshalb nicht übernommen.
  return p
}

/** Der Zug `uci` ist in der Stellung `fen` erlaubt, und beide sind heil. */
function istStellungMitZug(fen: unknown, uci: unknown): boolean {
  if (!istText(fen) || !istText(uci) || !UCI.test(uci)) return false
  try {
    return spieleUci(new Chess(fen), uci) !== null
  } catch {
    return false
  }
}

const istUci = (w: unknown) => istText(w) && UCI.test(w)
const istMatt = (w: unknown) => w === null || (typeof w === 'number' && Number.isInteger(w))

function istUrteil(u: unknown): u is Zugurteil {
  return istObjekt(u) && istText(u.bewertung) && Object.hasOwn(ZUG_SYMBOLE, u.bewertung)
    && istZahl(u.gewinnVorher) && istZahl(u.gewinnNachher) && istZahl(u.verlust)
    && (u.bestzug === null || istUci(u.bestzug)) && liste(u.besteFolge).every(istUci) && liste(u.folge).every(istUci)
    && Array.isArray(u.besteFolge) && Array.isArray(u.folge) && istMatt(u.mattVorher) && istMatt(u.mattNachher)
}

function alsFehler(w: unknown): Eigenfehler | null {
  if (!istObjekt(w) || !istText(w.id) || !istStellungMitZug(w.fen, w.uci) || !istText(w.san)) return null
  if ((w.farbe !== 'w' && w.farbe !== 'b') || !istZeit(w.zeit) || !istZeit(w.faellig) || !istZahl(w.stufe) || !istText(w.muster) || !Object.hasOwn(MUSTER, w.muster)) return null
  if (!istUrteil(w.urteil)) return null
  if (w.davor !== null && !(istObjekt(w.davor) && istStellungMitZug(w.davor.fen, w.davor.uci))) return null
  return { ...(w as unknown as Eigenfehler), partien: texte(w.partien) }
}

/** Was der Gegner drohte: ein paar Züge, als wäre er gleich noch einmal dran. Leer, wenn es nicht eilte. */
function istDrohung(w: unknown, fen: string): boolean {
  if (!Array.isArray(w) || w.length > 3 || !w.every(istUci)) return false
  const spiel = amZugWaere(fen, andere(new Chess(fen).turn()))
  return w.length === 0 || (spiel !== null && w.every((u) => spieleUci(spiel, u as string) !== null))
}

const FUNDE = new Set(['drohung', 'helfer', 'reihenfolge', 'verfrueht'])
const PAARE = new Set(['dl', 'dt', 'ds', 'db', 'tl', 'ts'])

/** Jeder Zug muss in seiner Stellung gehen, auch die nach der Antwort des Gegners. */
function sindZugwerte(w: unknown, fen: string, tiefer = true): w is Zugwert[] {
  return Array.isArray(w) && w.length > 0 && w.length <= 20 && w.every((z) => {
    if (!istObjekt(z) || !istStellungMitZug(fen, z.uci) || !istZahl(z.gewinn) || !Array.isArray(z.folge)) return false
    const spiel = new Chess(fen)
    spieleUci(spiel, z.uci as string)
    if (!z.folge.every((u) => istUci(u) && spieleUci(spiel, u) !== null)) return false
    if (z.danach === undefined) return true
    const danach = new Chess(fen)
    if (!tiefer || !spieleUci(danach, z.uci as string) || !z.folge[0] || !spieleUci(danach, z.folge[0])) return false
    return sindZugwerte(z.danach, danach.fen(), false)
  })
}

function alsAufbau(w: unknown): EigenerAufbau | null {
  if (!istObjekt(w) || !istText(w.id) || !w.id.startsWith('e') || !FUNDE.has(w.fund as string) || !(w.paar === null || PAARE.has(w.paar as string))) return null
  if (typeof w.klar !== 'boolean' || !istStellungMitZug(w.start, w.davor) || !istText(w.partie) || !istZahl(w.halbzug) || !istZeit(w.zeit)) return null
  const spiel = new Chess(w.start as string)
  spieleUci(spiel, w.davor as string)
  return istDrohung(w.droht, spiel.fen()) && sindZugwerte(w.zuege, spiel.fen()) ? (w as unknown as EigenerAufbau) : null
}

/** Spielt eine Sicherung ein. „fremd“: keine Datei von Zentrum. „gestoert“: Die Datenbank antwortet nicht, nichts wurde geändert. */
export async function spieleEin(text: string): Promise<Umfang | 'fremd' | 'gestoert'> {
  let d: unknown
  try {
    d = JSON.parse(text)
  } catch {
    return 'fremd'
  }
  if (!istObjekt(d) || d.art !== KENNUNG || !istZahl(d.fassung) || d.fassung > FASSUNG) return 'fremd'
  // Nur wer alles kennt, was schon da ist, zählt nichts doppelt.
  const partien = await vollstaendig()
  if (!partien) return 'gestoert'
  const e = istObjekt(d.einstellungen) ? d.einstellungen : {}
  const lektionenVorher = einstellung('lektionen').length
  const sterne = () => Object.values(einstellung('level')).reduce((a, b) => a + b, 0)
  const sterneVorher = sterne()
  const stand = () => JSON.stringify(NAMEN.map((n) => einstellung(n)))
  const standVorher = stand()

  const nimm = <N extends (typeof NAMEN)[number]>(name: N, wert: Einstellungen[N]) => setzeEinstellung(name, vereine(name, einstellung(name), wert))
  nimm('lektionen', texte(e.lektionen))
  nimm('eroeffnungen', texte(e.eroeffnungen))
  nimm('lieblinge', texte(e.lieblinge))
  nimm('eigeneFehler', liste(e.eigeneFehler).map(alsFehler).filter((f) => f !== null))
  nimm('eigeneAufbauten', liste(e.eigeneAufbauten).map(alsAufbau).filter((f) => f !== null))
  if (istObjekt(e.level)) {
    nimm('level', Object.fromEntries(Object.entries(e.level).filter(([nr, s]) => /^[1-9]\d{0,2}$/.test(nr) && Number(nr) <= ANZAHL && (s === 1 || s === 2 || s === 3))) as Record<number, number>)
  }
  if (istObjekt(e.sturm) && istZahl(e.sturm.rekord)) nimm('sturm', { rekord: e.sturm.rekord })
  if (istObjekt(e.taktikWertung) && istZahl(e.taktikWertung.wertung) && istZahl(e.taktikWertung.anzahl)) {
    nimm('taktikWertung', { wertung: e.taktikWertung.wertung, anzahl: e.taktikWertung.anzahl })
  }

  const uebungen = ergaenzeAktivitaeten(liste(d.aktivitaeten).map(alsAktivitaet).filter((a) => a !== null))
  const da = new Set(partien.map((p) => p.id))
  const neu = liste(d.partien).map(alsPartie).filter((p) => p !== null && !da.has(p.id)) as GespeichertePartie[]
  for (const p of neu) await partieMerken(p)
  return { uebungen, partien: neu.length, lektionsaufgaben: einstellung('lektionen').length - lektionenVorher, sterne: sterne() - sterneVorher, geaendert: stand() !== standVorher || uebungen > 0 || neu.length > 0 }
}
