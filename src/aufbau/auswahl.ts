// Was kommt als Nächstes? Alles folgt aus den gespeicherten Übungen: welche Aufbauten schon dran waren, wie viel Hilfe
// es noch gibt und wie schwer die Stellung sein darf. Eine Einheit hat sechs Stellungen, die letzte ist ohne Hilfen.
import type { Aktivitaet } from '../fortschritt/statistik'
import { spieleNach, type Aufbauaufgabe, type Stellungsart } from './aufgabe'
import { PAARE, type Paar } from './bild'
import { KOENNEN, passt, type Koennen, type Stufe, type Uebungsart } from './uebung'

export const EINHEIT = 6

export interface Uebungswahl {
  id: string
  art: Uebungsart
  stufe: Stufe
  /** Ohne jede Hilfe und möglichst mit einer unbekannten Stellung. */
  pruefung: boolean
  /** Nachbesprechung einer eigenen Partie: alle fünf Fragen der Reihe nach. Zählt nicht zur Einheit. */
  alle?: boolean
}

/** Wiederholungen einer gerade gelösten Stellung zählen nicht. */
export const aufbauVersuche = (alle: readonly Aktivitaet[]) => alle.filter((a) => a.typ === 'aufbau' && !a.wiederholt)

const sauber = (liste: Aktivitaet[]) => liste.filter((a) => a.richtig).length

/** Mit so vielen sauberen Lösungen (oder Versuchen) kommt der nächste Aufbau dazu. */
const WEITER = { sauber: 2, versuche: 4 }

/** Diese Aufbauten kennt man schon, dazu der eine, der jetzt neu ist. */
export function offenePaare(versuche: Aktivitaet[]): Paar[] {
  const offen: Paar[] = []
  for (const p of PAARE) {
    offen.push(p)
    const dazu = versuche.filter((a) => a.thema === p)
    if (sauber(dazu) < WEITER.sauber && dazu.length < WEITER.versuche) break
  }
  return offen
}

/** Je mehr gelingt, desto weniger Hilfe. Klappt es zuletzt oft nicht, gibt es wieder mehr. */
export function stufeFuer(versuche: Aktivitaet[], paar: Paar | null): Stufe {
  const dazu = paar ? versuche.filter((a) => a.thema === paar) : versuche
  const n = sauber(dazu)
  const stufe = n >= 6 ? 3 : n >= 2 ? 2 : 1
  const letzte = dazu.slice(-3)
  const zuSchwer = letzte.length === 3 && sauber(letzte) <= 1
  return Math.max(1, zuSchwer ? stufe - 1 : stufe) as Stufe
}

/** Selten geübte und oft verfehlte Aufbauten zuerst. Bei Gleichstand gilt die Lernreihenfolge. */
export function naechstesPaar(versuche: Aktivitaet[], offen: Paar[]): Paar {
  const zuletzt = versuche.slice(-18)
  const dran = (p: Paar) => {
    const dazu = zuletzt.filter((a) => a.thema === p)
    return dazu.length * (0.4 + sauber(dazu) / Math.max(1, dazu.length))
  }
  return offen.reduce((a, b) => (dran(b) < dran(a) ? b : a))
}

/** Gleichmäßig gestreute, aber wiederholbare Zahl: Beim Neuladen steht dieselbe Stellung da. */
const streue = (n: number) => ((n * 2654435761) >>> 0) % 1000

/** Die erste Einheit beginnt mit einzelnen Zügen. Danach sind alle fünf Übungsarten dabei. */
const ERSTE: Uebungsart[] = ['feld', 'figur', 'drohung', 'feld', 'lohnt']
const DANACH: Uebungsart[][] = [
  ['figur', 'reihenfolge', 'drohung', 'lohnt', 'feld'],
  ['reihenfolge', 'lohnt', 'figur', 'drohung', 'reihenfolge'],
  ['drohung', 'figur', 'lohnt', 'reihenfolge', 'lohnt'],
]

/** In der Prüfung und bei „Lohnt sich das?“ darf man an der Art der Aufgabe nichts ablesen. */
const PRUEFUNGEN: Stellungsart[] = ['zug', 'anders', 'reihe', 'zug', 'sofort', 'reihe', 'zug']
const ABWAEGEN: Stellungsart[] = ['anders', 'zug', 'sofort', 'zug', 'anders', 'reihe', 'sofort']

export const fenVon = (a: Aufbauaufgabe) => spieleNach(a.start, a.vorher).at(-1)?.after ?? a.start

/**
 * Die nächste Übung. Die Stellungen kommen vom leichtesten zum schwersten, solange sie gelingen. Was nicht geklappt
 * hat, kommt nach einigen anderen wieder. `eigene` sind Stellungen aus den eigenen Partien.
 */
export function naechsteUebung(alle: Aufbauaufgabe[], aktivitaeten: readonly Aktivitaet[], eigene: Aufbauaufgabe[] = [], ausser?: string): Uebungswahl | null {
  const versuche = aufbauVersuche(aktivitaeten)
  const n = versuche.length
  const [einheit, platz] = [Math.floor(n / EINHEIT), n % EINHEIT]
  const pruefung = platz === EINHEIT - 1
  const letzte = new Map(versuche.map((a, i) => [a.raetselId!, { richtig: a.richtig, vor: n - i }]))
  const offen = offenePaare(versuche)
  const paar = naechstesPaar(versuche, offen)
  const gelungen = sauber(versuche)

  // Eigene Stellungen erst, wenn die Grundlagen sitzen, und dann höchstens eine je Einheit.
  if (platz === 3 && gelungen >= 8) {
    const eigen = eigene.filter((a) => a.id !== ausser && !letzte.has(a.id))[0]
    if (eigen) return { id: eigen.id, art: 'lohnt', stufe: 3, pruefung: true }
  }

  let art: Uebungsart = einheit === 0 ? (ERSTE[platz] ?? 'feld') : (DANACH[einheit % DANACH.length][platz] ?? 'feld')
  if (art === 'reihenfolge' && gelungen < 4) art = 'figur'
  const abwaegen = art === 'lohnt' || pruefung
  const wunsch: Stellungsart = pruefung ? (einheit === 0 ? 'zug' : PRUEFUNGEN[(einheit + gelungen) % PRUEFUNGEN.length])
    : art === 'lohnt' ? ABWAEGEN[versuche.filter((a) => a.zeitpunkt !== undefined).length % ABWAEGEN.length]
      : art === 'reihenfolge' ? 'reihe' : art === 'drohung' && gelungen >= 3 && streue(n) < 450 ? 'reihe' : 'zug'
  const ohnePaar = wunsch === 'sofort' || wunsch === 'anders'
  const stufe = pruefung ? 3 : stufeFuer(versuche, abwaegen ? null : paar)

  const passend = alle.filter((a) => a.id !== ausser && a.art === wunsch && (ohnePaar || a.paar === paar) && (!abwaegen || a.klar || pruefung))
  // Alle paar Stellungen kommt eine zurück, die zuletzt nicht gelungen ist.
  const offenGeblieben = passend.filter((a) => letzte.has(a.id) && !letzte.get(a.id)!.richtig && letzte.get(a.id)!.vor > EINHEIT)
  const neu = passend.filter((a) => !letzte.has(a.id))
  const vorrat = !pruefung && offenGeblieben.length > 0 && streue(n + 7) < 350 ? offenGeblieben
    : neu.length > 0 ? neu : [...passend].sort((a, b) => letzte.get(b.id)!.vor - letzte.get(a.id)!.vor)
  if (vorrat.length === 0) return ersatz(alle, letzte, ausser)
  // Leichte zuerst. Das Fenster rückt mit jeder gelungenen Lösung dieser Art weiter.
  const geschafft = sauber(versuche.filter((a) => (ohnePaar ? passend.some((x) => x.id === a.raetselId) : a.thema === paar)))
  const ab = Math.min(Math.max(0, vorrat.length - 8), geschafft)
  const fenster = vorrat.slice(ab, ab + 8)
  const start = streue(n + 3) % fenster.length
  for (let i = 0; i < fenster.length; i++) {
    const a = fenster[(start + i) % fenster.length]
    if (passt(a, art, fenVon(a))) return { id: a.id, art, stufe, pruefung }
  }
  // „Welche Figur fehlt?“ braucht einen Helfer, der schon steht. Sonst ist nur noch ihr Feld gesucht.
  return { id: fenster[start].id, art: ohnePaar ? 'lohnt' : wunsch === 'reihe' ? 'reihenfolge' : 'feld', stufe, pruefung }
}

/** Für diesen Aufbau ist alles gelöst: irgendeine Stellung, die am längsten her ist. */
function ersatz(alle: Aufbauaufgabe[], letzte: Map<string, { vor: number }>, ausser?: string): Uebungswahl | null {
  const a = alle.filter((x) => x.id !== ausser).sort((x, y) => (letzte.get(y.id)?.vor ?? Infinity) - (letzte.get(x.id)?.vor ?? Infinity))[0]
  return a ? { id: a.id, art: a.art === 'reihe' ? 'reihenfolge' : a.art === 'zug' ? 'feld' : 'lohnt', stufe: 2, pruefung: false } : null
}

/** Nach mehreren Fehlern: derselbe Aufbau, aber leichter und mit Hilfen. */
export function einfachere(alle: Aufbauaufgabe[], a: Aufbauaufgabe, aktivitaeten: readonly Aktivitaet[]): Uebungswahl | null {
  const gesehen = new Set(aufbauVersuche(aktivitaeten).map((x) => x.raetselId))
  // Die Stellungen sind nach Schwierigkeit geordnet: Die erste neue ist die leichteste.
  const leicht = alle.filter((x) => x.id !== a.id && x.art === 'zug' && (!a.paar || x.paar === a.paar))
  const ziel = leicht.find((x) => !gesehen.has(x.id) && x.schwere <= a.schwere) ?? leicht[0]
  return ziel ? { id: ziel.id, art: 'feld', stufe: 1, pruefung: false } : null
}

// ---------- Lernerfolg ----------

export interface Koennensstand {
  koennen: Koennen
  name: string
  richtig: number
  gesamt: number
}

const FELD: Record<Koennen, 'figur' | 'zielfeld' | 'folge' | 'zeitpunkt'> = { figur: 'figur', feld: 'zielfeld', folge: 'folge', zeit: 'zeitpunkt' }

/** Wie oft gelang was ohne Hilfe? Gezählt werden die letzten 20 Messungen. */
export function koennensstand(versuche: Aktivitaet[], hoechstens = 20): Koennensstand[] {
  return (Object.keys(KOENNEN) as Koennen[]).map((k) => {
    const werte = versuche.map((a) => a[FELD[k]]).filter((w) => w !== undefined).slice(-hoechstens)
    return { koennen: k, name: KOENNEN[k], richtig: werte.filter(Boolean).length, gesamt: werte.length }
  })
}

/** So heißen die Messungen in der gespeicherten Übung. */
export const alsMessung = (m: Partial<Record<Koennen, boolean>>): Partial<Pick<Aktivitaet, 'figur' | 'zielfeld' | 'folge' | 'zeitpunkt'>> =>
  Object.fromEntries((Object.entries(m) as [Koennen, boolean | undefined][]).filter(([, w]) => w !== undefined).map(([k, w]) => [FELD[k], w]))
