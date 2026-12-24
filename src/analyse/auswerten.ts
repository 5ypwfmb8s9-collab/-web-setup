// Verbindet die Partie-Analyse mit Stockfish und dem Speicher.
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
    { farbe: p.farbe ?? 'w', vorgabe: p.vorgabe, fortschritt: (n, gesamt) => fortschritt(n / gesamt), abbruch, theorie: theorieZug },
  )
  if (!ergebnis) {
    ;(suche as Suche | null)?.verwerfen()
    return null
  }
  // Inzwischen kann das Urteil über den letzten Zug dazugekommen sein. Ergänzt wird, was jetzt gespeichert ist.
  await partieMerken({ ...((await partieLesen(p.id)) ?? p), auswertung: ergebnis })
  merkeAktivitaet({ typ: 'analyse', thema: 'analyse', richtig: true })
  return ergebnis
}
