import { useEffect, type ReactNode } from 'react'
import { Fehlergrenze, SeiteKaputt } from './bausteine/Fehlergrenze'
import { TabLeiste } from './bausteine/Rahmen'
import { NeueFigur } from './fortschritt/NeueFigur'
import { gehe, istVollbild, useOrt, type Ort } from './navigation'
import { Start } from './seiten/Start'
import { StrategieSeite } from './seiten/Strategie'
import { PartieNeu } from './seiten/PartieNeu'
import { PartieSeite } from './seiten/Partie'
import { AufgabenEroeffnungen } from './seiten/AufgabenEroeffnungen'
import { AufgabenListe } from './seiten/AufgabenListe'
import { AufgabeSeite } from './seiten/Aufgabe'
import { AufgabenUebersicht } from './seiten/AufgabenUebersicht'
import { AufgabenVerlauf } from './seiten/AufgabenVerlauf'
import { AufbauSeite } from './seiten/Aufbau'
import { AnalyseSeite } from './seiten/Analyse'
import { Erkunden } from './seiten/Erkunden'
import { Eroeffnungen } from './seiten/Eroeffnungen'
import { EroeffnungSeite, LinieSeite } from './seiten/EroeffnungUeben'
import { MeineFehler, MeineFehlerUeben } from './seiten/MeineFehler'
import { AllePartien, Fortschritt } from './seiten/Fortschritt'
import { LevelSeite } from './seiten/Level'
import { LevelKarte } from './seiten/LevelKarte'
import { LektionSeite } from './seiten/Lektion'
import { Lernen } from './seiten/Lernen'
import { Mehr } from './seiten/Mehr'
import { MehrInstallieren, MehrUeber } from './seiten/MehrApp'
import { MehrKi } from './seiten/MehrKi'
import { MehrSicherung } from './seiten/MehrSicherung'
import { MehrStockfish } from './seiten/MehrStockfish'
import { Sturm } from './seiten/Sturm'
import { VerzeichnisSeite } from './seiten/Verzeichnis'

function Seite({ ort }: { ort: Ort }): ReactNode {
  const [a, b, c] = ort.teile
  if (a === undefined) return <Start />
  if (a === 'partie') return b === 'neu' ? <PartieNeu /> : <PartieSeite />
  if (a === 'aufgaben') {
    if (b === undefined) return <AufgabenListe />
    if (b === 'sturm') return <Sturm />
    if (b === 'plan') return <StrategieSeite />
    if (b === 'aufbau') return <AufbauSeite />
    if (b === 'strategie') return <AufgabenListe bereich="strategie" />
    if (b === 'meine') return c === 'ueben' ? <MeineFehlerUeben /> : <MeineFehler />
    if (b === 'uebersicht') return <AufgabenUebersicht />
    if (b === 'verlauf') return <AufgabenVerlauf />
    if (b === 'eroeffnungen') return <AufgabenEroeffnungen />
    if (b === 't' || b === 'e' || b === 'tag' || b === 'id' || b === 'fehler') return <AufgabeSeite />
  }
  if (a === 'lernen') {
    if (b === undefined) return <Lernen />
    if (b === 'eroeffnungen') return <Eroeffnungen />
    if (b === 'eroeffnung') return <EroeffnungSeite />
    if (b === 'verzeichnis') return <VerzeichnisSeite />
    if (b === 'linie') return <LinieSeite />
    if (b === 'erkunden') return <Erkunden />
    return <LektionSeite />
  }
  if (a === 'fortschritt') return b === 'partien' ? <AllePartien /> : <Fortschritt />
  if (a === 'analyse' && b !== undefined) return <AnalyseSeite />
  if (a === 'level') return b === undefined ? <LevelKarte /> : <LevelSeite />
  if (a === 'mehr') {
    if (b === undefined) return <Mehr />
    if (b === 'ki') return <MehrKi />
    if (b === 'stockfish') return <MehrStockfish />
    if (b === 'sicherung') return <MehrSicherung />
    if (b === 'installieren') return <MehrInstallieren />
    if (b === 'ueber') return <MehrUeber />
  }
  return <Unbekannt />
}

/** Alte oder falsch getippte Adressen führen zur Startseite. */
function Unbekannt() {
  useEffect(() => gehe('/', { ersetzen: true }), [])
  return null
}

export default function App() {
  const ort = useOrt()
  const voll = istVollbild(ort)
  return (
    <div className={`auftritt ${voll ? '' : 'breit:pl-[212px]'}`}>
      <NeueFigur />
      <Fehlergrenze neuBei={ort.pfad} ersatz={<SeiteKaputt />}><Seite ort={ort} /></Fehlergrenze>
      {!voll && <TabLeiste />}
    </div>
  )
}
