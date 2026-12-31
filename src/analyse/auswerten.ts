// Verbindet die Partie-Analyse mit Stockfish und dem Speicher.
import { Chess } from 'chess.js'
import { spieleNach } from '../aufbau/aufgabe'
import { pruefeNach } from '../aufbau/eigene'
import { analyseEngine } from '../engine/engines'
import type { Suche } from '../engine/EngineClient'
import { partie } from '../partie/laufend'
import { merkeAktivitaet } from '../speicher/aktivitaeten'
import { ladeBuch, theorieZug } from '../eroeffnung/buch'
import { einstellung } from '../speicher/einstellungen'
import { partieLesen, partieMerken, type GespeichertePartie } from '../speicher/partien'
import { FASSUNG, analysierePartie, type PartieAnalyse } from './partie'

const JE_STELLUNG = {
  schnell: { bedenkzeitMs: 250, tiefe: 14 },
  normal: { bedenkzeitMs: 550, tiefe: 17 },
  gruendlich: { bedenkzeitMs: 1500, tiefe: 21 },
}

/** Ältere Fassungen der App haben Analysen anders gespeichert. Die werden neu gerechnet. */
export function istAktuell(a: PartieAnalyse | undefined, p: GespeichertePartie): a is PartieAnalyse {
  return Boolean(a && a.fassung === FASSUNG && a.kurve?.length === p.uci.length + 1 && a.zuege?.length === p.uci.length)
}

/** Inzwischen kann das Urteil über den letzten Zug dazugekommen sein. Ergänzt wird, was jetzt gespeichert ist. */
const behalte = async (p: GespeichertePartie, auswertung: PartieAnalyse) => partieMerken({ ...((await partieLesen(p.id)) ?? p), auswertung })

/**
 * Rechnet die ganze Partie durch und speichert das Ergebnis bei der Partie. War es gerade die
 * laufende Partie, sind die meisten Stellungen schon bekannt und müssen nicht neu gerechnet werden.
 */
export async function wertePartieAus(p: GespeichertePartie, fortschritt: (anteil: number) => void, abbruch: () => boolean): Promise<PartieAnalyse | null> {
  const grenze = JE_STELLUNG[einstellung('engine').gruendlichkeit]
  const gleiche = partie.zustand()?.id === p.id
  let suche: Suche | null = null
  await ladeBuch()
  const ergebnis = await analysierePartie(
    p.uci,
    async (halbzug) => {
      const bekannt = gleiche ? partie.analyseNach(halbzug) : null
      if (bekannt && bekannt.varianten.length > 0) return bekannt
      suche = analyseEngine.suche({ zuege: p.uci.slice(0, halbzug), optionen: { MultiPV: 2 }, ...grenze })
      return suche.ergebnis
    },
    { farbe: p.farbe ?? 'w', vorgabe: p.vorgabe, fortschritt: (n, gesamt) => fortschritt((n / gesamt) * 0.95), abbruch, theorie: theorieZug },
  )
  if (!ergebnis) {
    ;(suche as Suche | null)?.verwerfen()
    return null
  }
  // Ab hier ist die Auswertung fertig. Wer die Seite jetzt verlässt, behält sie.
  await behalte(p, ergebnis)
  merkeAktivitaet({ typ: 'analyse', thema: 'analyse', richtig: true })
  const auswertung = await pruefeAngriffe(p, ergebnis, abbruch)
  if (abbruch()) return null
  fortschritt(1)
  return auswertung ?? ergebnis
}

/** Sucht zu einer fertigen Auswertung die Angriffe, die möglich gewesen wären, und speichert sie dazu. null: abgebrochen oder ohne Stockfish. */
export async function pruefeAngriffe(p: GespeichertePartie, a: PartieAnalyse, abbruch: () => boolean): Promise<PartieAnalyse | null> {
  const grenze = JE_STELLUNG[einstellung('engine').gruendlichkeit]
  const rechne = (stellung: { zuege: string[] } | { fen: string }) => analyseEngine.suche({ ...stellung, optionen: { MultiPV: 1 }, ...grenze }).ergebnis
  const nachpruefung = await pruefeNach(a, spieleNach(new Chess().fen(), p.uci), p.farbe ?? 'w', p.vorgabe ?? 0, {
    zug: (halbzug, uci) => rechne({ zuege: [...p.uci.slice(0, halbzug), uci] }),
    stellung: (fen) => rechne({ fen }),
  }, abbruch).catch(() => null)
  if (!nachpruefung) return null
  const auswertung: PartieAnalyse = { ...a, nachpruefung }
  await behalte(p, auswertung)
  return auswertung
}
