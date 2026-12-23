import { useMemo, useState } from 'react'
import { Chess } from 'chess.js'
import { Knopf } from '../bausteine/Bedienung'
import { Leer } from '../bausteine/Leer'
import { Liste, Ueberschrift, Zeile } from '../bausteine/Liste'
import { Unterseite } from '../bausteine/Rahmen'
import { MiniBrett } from '../brett/MiniBrett'
import { niveauAusWertung } from '../coach/niveau'
import { MUSTER, faellige, gelernt, haeufigkeit, type Eigenfehler } from '../fehler/gedaechtnis'
import { merkeUebung } from '../fehler/merken'
import { spieleUci } from '../game/notation'
import { gehe } from '../navigation'
import { Fehleruebung } from '../partie/Fehleruebung'
import { useEinstellung } from '../speicher/einstellungen'
import { useNiveau } from '../speicher/niveau'

/** Ab so vielen Fehlern derselben Art ist es eine Gewohnheit. */
const OFT = 3

const stellungen = (n: number) => (n === 1 ? 'eine Stellung' : `${n} Stellungen`)

/** Was die App über die eigenen Fehler gegen Stockfish weiß. */
export function MeineFehler() {
  const liste = useEinstellung('eigeneFehler')
  const [jetzt] = useState(() => new Date())
  const offen = useMemo(() => faellige(liste, jetzt), [liste, jetzt])
  const arten = haeufigkeit(liste)
  const geschafft = liste.filter(gelernt).length
  const naechste = liste.filter((f) => !gelernt(f)).map((f) => f.faellig).sort()[0]
  if (liste.length === 0) {
    return (
      <Unterseite titel="Meine Fehler" ziel="/aufgaben">
        <Leer figuren={[{ s: 0, z: 0, farbe: 'b', art: 'b' }, { s: 2, z: 2, farbe: 'w', art: 'q' }]} weg={[[0, 0], [1, 1], [2, 2]]} titel="Aus Fehlern werden Aufgaben" knopf="Partie spielen" zu="/partie/neu">
          <p>Machst du gegen Stockfish einen Fehler, merkt sich die App die Stellung und legt sie dir später wieder vor.</p>
          <p>Ältere Partien kommen dazu, wenn du ihre Analyse öffnest. Alles bleibt auf diesem Gerät.</p>
        </Leer>
      </Unterseite>
    )
  }
  return (
    <Unterseite titel="Meine Fehler" ziel="/aufgaben">
      <div className="-mx-4 flex items-stretch bg-karte breit:mx-0">
        <MiniBrett fen={(offen[0] ?? liste[liste.length - 1]).fen} unten={(offen[0] ?? liste[liste.length - 1]).farbe} className="w-[42%] max-w-[230px] shrink-0" />
        <div className="flex min-w-0 flex-1 flex-col p-4">
          <h2 className="text-[21px] leading-[25px] font-semibold">{offen.length > 0 ? `Heute ${stellungen(offen.length)}` : 'Für heute fertig'}</h2>
          <p className="mt-1.5 text-[15.5px] leading-[20px] text-leise">{offen.length > 0 ? 'Aus deinen Partien. Findest du diesmal den besseren Zug?' : naechste ? `Die nächste kommt am ${new Date(naechste).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' })}.` : 'Du hast alle deine Fehler gelernt.'}</p>
          {offen.length > 0 && <Knopf art="haupt" className="mt-3 self-start" onClick={() => gehe('/aufgaben/meine/ueben')}>Jetzt üben</Knopf>}
        </div>
      </div>
      <Ueberschrift neben={geschafft > 0 && <span className="text-[15.5px] text-leise">{geschafft} gelernt</span>}>{arten[0].anzahl >= OFT ? 'Diese Fehler machst du oft' : 'Deine Fehler bisher'}</Ueberschrift>
      <Liste>
        {arten.map(({ muster, anzahl }) => (
          <Zeile
            key={muster}
            feld={<span className="font-titel text-[22px] font-semibold tabular-nums"><span className="sr-only">Anzahl: </span>{anzahl}</span>}
            titel={MUSTER[muster].titel}
            text={`${MUSTER[muster].text} ${MUSTER[muster].uebung}.`}
            zu={MUSTER[muster].zu}
          />
        ))}
      </Liste>
      <p className="mt-4 text-[14.5px] leading-5 text-leise">Gelöste Stellungen kommen nach 1, 3 und 7 Tagen wieder. Nach vier Treffern in Folge gelten sie als gelernt.</p>
    </Unterseite>
  )
}

export function MeineFehlerUeben() {
  const liste = useEinstellung('eigeneFehler')
  // Die Reihe steht beim Öffnen fest, sonst rutscht beim Lösen alles nach.
  const [reihe] = useState<Eigenfehler[]>(() => faellige(liste, new Date()).slice(0, 10))
  const [nr, setNr] = useState(0)
  const { wertung } = useEinstellung('taktikWertung')
  const niveau = useNiveau(niveauAusWertung(wertung))
  const f = reihe[nr]
  const davor = useMemo(() => (f?.davor ? spieleUci(new Chess(f.davor.fen), f.davor.uci) : null), [f])
  const z = useMemo(() => f && { ...f.urteil, fen: f.fen, uci: f.uci, san: f.san, farbe: f.farbe }, [f])
  const fertig = () => gehe('/aufgaben/meine', { ersetzen: true, art: 'zurueck' })
  if (!f || !z) {
    return (
      <Unterseite titel="Meine Fehler" ziel="/aufgaben/meine">
        <p className="text-[16px] leading-[23px]">Heute steht keine Stellung mehr an.</p>
        <Knopf art="haupt" className="mt-5 w-full" onClick={fertig}>Zur Übersicht</Knopf>
      </Unterseite>
    )
  }
  return (
    <Fehleruebung
      key={f.id}
      z={z}
      davor={davor}
      niveau={niveau}
      // Die Art des Fehlers würde die Lösung verraten.
      nummer={reihe.length === 1 ? 'Aus deiner Partie' : `Stellung ${nr + 1} von ${reihe.length}`}
      ende="Fertig"
      onZurueck={fertig}
      onWeiter={nr + 1 < reihe.length ? () => setNr(nr + 1) : null}
      onErgebnis={(sauber) => merkeUebung(f.id, sauber)}
    />
  )
}
