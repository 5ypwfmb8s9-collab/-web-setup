import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Chess, type Move } from 'chess.js'
import { ArrowLeftRight, BookOpen, Check, CircleCheck, CircleX, Compass, Eye, Pencil, RotateCcw, Swords, Target, Undo2 } from 'lucide-react'
import { Knopf } from '../bausteine/Bedienung'
import { Herz } from '../bausteine/Herz'
import { Randzug } from '../bausteine/LinienRaster'
import { Liste, Ueberschrift, Zeile } from '../bausteine/Liste'
import { BrettSeite, Kopf, Unterseite, Werkzeug, Werkzeugleiste } from '../bausteine/Rahmen'
import { Brett } from '../brett/Brett'
import { useStift } from '../brett/stift'
import { Stiftleiste } from '../brett/Stiftleiste'
import { ladeBuch, theorieZug } from '../eroeffnung/buch'
import { grundZu } from '../eroeffnung/gruende'
import { ideeZu } from '../eroeffnung/ideen'
import { KURSE, kennungDer, schritte, zuegeDer, type Kurs } from '../eroeffnung/kurse'
import { adresseZu, kennungZu, merkeGelernt } from '../eroeffnung/lernstand'
import { lieblingEintrag, lieblingKurs, setzeLiebling } from '../eroeffnung/lieblinge'
import { eintragDer, idAus, kursZu, kurzVon, ladeVerzeichnis, lernSeite, risiko, seiteVon, useVerzeichnis, type Eintrag, type Verzeichnis } from '../eroeffnung/verzeichnis'
import { sanDeutsch, spieleUci } from '../game/notation'
import { gehe, useOrt } from '../navigation'
import { PartieAb } from '../partie/PartieAb'
import { warumUnerlaubt } from '../partie/regeln'
import { merkeAktivitaet } from '../speicher/aktivitaeten'
import { useEinstellung } from '../speicher/einstellungen'
import { spiele, spieleZug } from '../ton/ton'

const GEGNER_MS = 700
const FALSCH_MS = 900

interface Andere {
  titel: string
  text?: string
  zu: string
  gelernt?: boolean
  /** Was auf dem Feld am Rand steht. */
  feld: ReactNode
}

interface Uebung {
  /** Unter dieser Kennung zählt die Variante als gelernt. */
  kennung: string
  /** Diese Kennung merkt sich das Herz: den ganzen Kurs oder den Eintrag, egal mit welcher Seite. */
  liebling: string
  titel: string
  unter: string
  /** Diese Seite übst du. */
  farbe: 'w' | 'b'
  zuege: Move[]
  /** Warum der jeweilige Zug gespielt wird. */
  gruende: string[]
  /** Worum es geht, je Seite ein Satz. Steht vor dem ersten Zug und am Ende. */
  ideen: { w: string; b: string } | null
  /** Ehrlicher Hinweis, wenn eine Seite mit dieser Eröffnung klar schlechter steht. */
  hinweis: string | null
  /** Was nach dem letzten Zug zu tun ist. */
  danach: string | null
  andere: Andere[]
  naechste: Andere | null
  /** Dorthin führt „Zurück“, wenn man direkt auf diese Seite kam. */
  oben: string
}

export function EroeffnungSeite() {
  const { teile: [, , id, nr] } = useOrt()
  const kurs = KURSE.find((k) => k.id === id)
  const gelernt = useEinstellung('eroeffnungen')
  // Ohne Angabe geht es mit der ersten Variante weiter, die noch fehlt.
  const [offen] = useState(() => (kurs ? Math.max(0, kurs.linien.findIndex((_, i) => !gelernt.includes(kennungDer(kurs, i)))) : 0))
  const linie = nr === undefined ? offen : Number(nr)
  const gibtEs = kurs?.linien[linie] !== undefined
  useEffect(() => {
    if (!gibtEs) gehe('/lernen/eroeffnungen', { ersetzen: true })
  }, [gibtEs])
  return kurs && gibtEs ? <KursUeben key={`${kurs.id}${linie}`} k={kurs} linie={linie} gelernt={gelernt} /> : null
}

function KursUeben({ k, linie, gelernt }: { k: Kurs; linie: number; gelernt: string[] }) {
  const zuege = useMemo(() => zuegeDer(k, linie), [k, linie])
  const l = k.linien[linie]
  const andere = k.linien.map((x, i): Andere => ({ titel: x.titel, feld: <span className="font-titel text-[20px] font-semibold tabular-nums">{i + 1}</span>, text: gelernt.includes(kennungDer(k, i)) ? 'Gelernt' : undefined, gelernt: gelernt.includes(kennungDer(k, i)), zu: `/lernen/eroeffnung/${k.id}/${i}` }))
  return (
    <Training
      u={{
        kennung: kennungDer(k, linie),
        liebling: lieblingKurs(k),
        titel: k.name,
        unter: k.linien.length > 1 ? `Variante ${linie + 1} von ${k.linien.length}: ${l.titel}` : l.titel,
        farbe: k.farbe,
        zuege,
        gruende: schritte(k, linie).map(([, warum]) => warum),
        ideen: null,
        hinweis: null,
        danach: l.danach,
        andere: andere.filter((_, i) => i !== linie),
        naechste: andere[linie + 1] ?? null,
        oben: '/lernen/eroeffnungen',
      }}
    />
  )
}

/** Eine der vielen Eröffnungen aus dem Verzeichnis. */
export function LinieSeite() {
  const { teile: [, , id, seite] } = useOrt()
  const { verzeichnis, gestoert } = useVerzeichnis()
  const e = verzeichnis?.nachId.get(id ?? '')
  const fehlt = verzeichnis !== null && !e
  useEffect(() => {
    if (fehlt) gehe('/lernen/verzeichnis', { ersetzen: true })
  }, [fehlt])
  if (verzeichnis && e) return <LinieUeben key={`${e.id}${seite}`} e={e} v={verzeichnis} farbe={seite === 'w' || seite === 'b' ? seite : seiteVon(e)} />
  return <Laden titel="Eröffnung" gestoert={gestoert} ziel="/lernen/verzeichnis" />
}

export function Laden({ titel, gestoert, ziel }: { titel: string; gestoert: boolean; ziel: string }) {
  return (
    <Unterseite titel={titel} ziel={ziel}>
      {gestoert ? (
        <div role="alert">
          <p className="mt-2 text-[16px] leading-[22px]">Die Eröffnungen ließen sich nicht laden. Prüf deine Verbindung.</p>
          <Knopf className="mt-4" onClick={() => void ladeVerzeichnis()}>Noch einmal versuchen</Knopf>
        </div>
      ) : <p role="status" className="mt-2 text-[16px] text-leise">Eröffnungen werden geladen …</p>}
    </Unterseite>
  )
}

function LinieUeben({ e, v, farbe }: { e: Eintrag; v: Verzeichnis; farbe: 'w' | 'b' }) {
  const gelernt = useEinstellung('eroeffnungen')
  const zuege = useMemo(() => {
    const spiel = new Chess()
    return e.zuege.map((san) => spiel.move(san))
  }, [e])
  const gruende = useMemo(() => zuege.map((_, i) => grundZu(zuege.slice(0, i + 1), farbe)), [zuege, farbe])
  const familie = v.familien.find((f) => f.name === e.familie)
  const oben = `/lernen/verzeichnis/${familie?.kurz ?? ''}`
  const zeile = (x: Eintrag): Andere => ({
    titel: x.variante || x.familie,
    zu: adresseZu(x),
    gelernt: gelernt.includes(kennungZu(x, lernSeite(x))),
    feld: <Randzug san={x.zuege[x.laenge - 1]} farbe={seiteVon(x)} />,
  })
  // Was aus dieser Eröffnung werden kann, sonst ihre Geschwister. Alles Weitere steht auf der Seite der Familie.
  const kinder = v.eintraege.filter((x) => x.id.startsWith(`${e.id}_`) && x.familie === e.familie).sort((a, b) => b.partien - a.partien)
  const kurs = kursZu(e)
  const gegenseite = farbe === 'w' ? 'b' : 'w'
  // Danach kommt die häufigste Variante dieser Eröffnung, die noch fehlt.
  const naechste = familie?.eintraege.find((x) => x.id !== e.id && !gelernt.includes(kennungZu(x, lernSeite(x))))
  return (
    <Training
      u={{
        kennung: kennungZu(e, farbe),
        liebling: lieblingEintrag(e),
        titel: e.familie,
        unter: `${e.variante ? `${e.variante}, ` : ''}mit ${farbe === 'w' ? 'Weiß' : 'Schwarz'}`,
        farbe,
        zuege,
        gruende,
        ideen: ideeZu(e.name),
        hinweis: risiko(e, farbe),
        danach: null,
        andere: [
          { titel: `Mit ${gegenseite === 'w' ? 'Weiß' : 'Schwarz'} üben`, text: 'Dieselben Züge von der anderen Seite', zu: adresseZu(e, gegenseite), gelernt: gelernt.includes(kennungZu(e, gegenseite)), feld: <ArrowLeftRight className="size-6" strokeWidth={1.9} /> },
          ...(kurs ? [{ titel: `Kurs: ${kurs.kurs.name}`, text: kurs.kurs.linien[kurs.linie].titel, zu: `/lernen/eroeffnung/${kurs.kurs.id}/${kurs.linie}`, feld: <BookOpen className="size-6" strokeWidth={1.9} /> }] : []),
          ...kinder.slice(0, 6).map(zeile),
        ],
        naechste: naechste ? zeile(naechste) : null,
        oben,
      }}
    />
  )
}

type Rueckmeldung = { zug: Move; aufBrett: boolean; theorie: string | null }

function Training({ u }: { u: Uebung }) {
  const { zuege, gruende, farbe } = u
  const gelernt = useEinstellung('eroeffnungen')
  const liebling = useEinstellung('lieblinge').includes(u.liebling)
  const [n, setN] = useState(0)
  /** Mit Pfeil und Erklärung, danach aus dem Kopf. Was schon gelernt ist, beginnt gleich ohne Pfeile. */
  const [zeigen, setZeigen] = useState(() => !gelernt.includes(u.kennung))
  const [hilfe, setHilfe] = useState(false)
  const [patzer, setPatzer] = useState(0)
  const [falsch, setFalsch] = useState<Rueckmeldung | null>(null)
  const [meldung, setMeldung] = useState<string | null>(null)
  const [partieOffen, setPartieOffen] = useState(false)
  const [partieFarbe, setPartieFarbe] = useState(farbe)
  const fertig = n === zuege.length
  const dran = !fertig && zuege[n].color === farbe
  /** Der erste Zug, den man selbst macht. */
  const erster = farbe === 'w' ? 0 : 1

  const { verzeichnis } = useVerzeichnis()
  const familie = useMemo(() => verzeichnis && eintragDer(verzeichnis, zuege)?.e.familie, [verzeichnis, zuege])

  useEffect(() => { void ladeBuch() }, [])
  function spieleVor() {
    spieleZug(zuege[n])
    setHilfe(false)
    setFalsch(null)
    setMeldung(null)
    setN(n + 1)
    if (n + 1 < zuege.length) return
    if (!zeigen) {
      if (patzer === 0) merkeGelernt(u.kennung)
      merkeAktivitaet({ typ: 'lektion', thema: 'Eröffnung', richtig: patzer === 0 })
    }
    spiele('geschafft', 200)
  }
  useEffect(() => {
    if (fertig || dran) return
    // Beim Lernen bleibt Zeit, die Erklärung zum eigenen Zug zu lesen: Den Gegner zieht man selbst weiter.
    if (zeigen && n > 0) return
    const t = setTimeout(spieleVor, GEGNER_MS)
    return () => clearTimeout(t)
  })
  useEffect(() => {
    if (!falsch?.aufBrett) return
    const t = setTimeout(() => setFalsch({ ...falsch, aufBrett: false }), FALSCH_MS)
    return () => clearTimeout(t)
  }, [falsch])

  const stellung = n > 0 ? zuege[n - 1].after : zuege[0].before
  const fen = falsch?.aufBrett ? falsch.zug.after : stellung
  const stift = useStift(fen)
  const pfeil = dran && !falsch?.aufBrett && (zeigen || hilfe)

  function zieh(uci: string): boolean {
    const zug = spieleUci(new Chess(stellung), uci)
    if (!zug || !dran) return false
    if (zug.lan === zuege[n].lan) {
      spieleVor()
      return true
    }
    spieleZug(zug)
    spiele('falsch', 130)
    setMeldung(null)
    setPatzer(patzer + 1)
    setFalsch({ zug, aufBrett: true, theorie: theorieZug(zug.before, zug.after) })
    return false
  }
  function neu(mitPfeil: boolean) {
    setN(0)
    setZeigen(mitPfeil)
    setHilfe(false)
    setPatzer(0)
    setFalsch(null)
    setMeldung(null)
  }

  const nummer = (i: number) => `${Math.floor(i / 2) + 1}${i % 2 === 0 ? '.' : '. …'} ${sanDeutsch(zuege[i].san)}`
  const ideen = u.ideen && (
    <div>
      <p><b className="font-semibold text-weg">Deine Idee: </b>{u.ideen[farbe]}</p>
      <p className="mt-1.5"><b className="font-semibold">Idee des Gegners: </b>{u.ideen[farbe === 'w' ? 'b' : 'w']}</p>
      {u.hinweis && <p className="mt-1.5"><b className="font-semibold">Gut zu wissen: </b>{u.hinweis}</p>}
    </div>
  )
  const wechsle = (zu: string) => gehe(zu, { ersetzen: true, art: 'gleich' })
  return (
    <>
      <BrettSeite
        kopf={<Kopf titel={u.titel} unter={u.unter} ziel={u.oben} neben={<Herz name="Lieblingseröffnung" an={liebling} onChange={(an) => setzeLiebling(u.liebling, an)} />} />}
        brett={(
          <Brett
            fen={fen}
            unten={farbe}
            letzter={falsch?.aufBrett ? falsch.zug : (zuege[n - 1] ?? null)}
            amZug={dran && !falsch?.aufBrett ? farbe : null}
            onZug={(von, nach, um) => zieh(von + nach + (um ?? ''))}
            onUnerlaubt={(von, nach) => { spiele('unerlaubt'); setMeldung(warumUnerlaubt(stellung, von, nach)) }}
            symbole={falsch?.aufBrett ? [{ feld: falsch.zug.to, art: 'falsch' }] : []}
            pfeile={pfeil ? [{ von: zuege[n].from, nach: zuege[n].to, farbe: 'weg' }] : []}
            stift={stift}
          />
        )}
        seite={(
          <section aria-label="Eröffnung" className="rollen min-h-0 flex-1 px-4 pt-4 pb-4 text-[16px] leading-[22px]">
            {fertig ? (
              <>
                <div role="status">
                  <div className="flex gap-3">
                    <CircleCheck aria-hidden="true" className="size-8 shrink-0 text-gut" strokeWidth={1.8} />
                    <p><b className="font-semibold">{zeigen ? 'So geht die Variante.' : patzer === 0 ? 'Aus dem Kopf gespielt.' : 'Geschafft, mit Hilfe.'}</b> {zeigen ? 'Spiel sie jetzt ohne Pfeile nach.' : patzer === 0 ? 'Diese Variante zählt als gelernt.' : 'Ohne Fehler und Hilfe zählt sie als gelernt.'}</p>
                  </div>
                  <div className="mt-3 border-t border-linie pt-3">{u.danach ? <p><b className="font-semibold text-weg">So geht es weiter: </b>{u.danach}</p> : ideen}</div>
                </div>
                <Liste className="mt-3">
                  <Zeile icon={Swords} titel="Gegen Stockfish weiterspielen" text="Eine Partie ab dieser Stellung" onClick={() => setPartieOffen(true)} />
                  <Zeile icon={Compass} titel="Weiter erkunden" text="Welche Züge hier üblich sind" zu={`/lernen/erkunden/${idAus(zuege.map((z) => z.san))}/${farbe}`} />
                  {familie && <Zeile icon={Target} titel="Taktik aus dieser Eröffnung" text={`Aufgaben aus Partien mit dieser Eröffnung: ${familie}`} zu={`/aufgaben/e/${kurzVon(familie)}`} />}
                </Liste>
              </>
            ) : (
              <>
                {n > 0 && <p className={dran && zeigen ? 'text-leise' : ''}><b className="font-semibold">{nummer(n - 1)} </b>{gruende[n - 1]}</p>}
                {dran && zeigen && <p role="status" className="mt-2.5 first:mt-0"><b className="font-semibold text-weg">Spiel {sanDeutsch(zuege[n].san)}. </b>{gruende[n]}</p>}
                {dran && !zeigen && !falsch && <p role="status" className="mt-2.5 font-semibold first:mt-0">{hilfe ? `Der Zug ist ${sanDeutsch(zuege[n].san)}.` : 'Du bist am Zug. Wie geht es weiter?'}</p>}
                {falsch && (
                  <div role="status" className="mt-3 flex gap-3">
                    <CircleX aria-hidden="true" className="size-8 shrink-0 text-schlecht" strokeWidth={1.8} />
                    <p>{falsch.theorie
                      ? `${sanDeutsch(falsch.zug.san)} wird auch gespielt${falsch.theorie === 'Eröffnungstheorie' ? '' : ` (${falsch.theorie})`}. In dieser Variante kommt ein anderer Zug.`
                      : `${sanDeutsch(falsch.zug.san)} gehört nicht zu dieser Variante.`} Versuch es noch einmal.</p>
                  </div>
                )}
                {meldung && <p role="alert" className="mt-3 text-schlecht">{meldung}</p>}
                {ideen && n <= erster && <div className="mt-4 border-t border-linie pt-3">{ideen}</div>}
              </>
            )}
            {u.andere.length > 0 && (fertig || n <= erster) && (
              <>
                <Ueberschrift>{u.danach ? 'Andere Varianten' : 'Dazu passt'}</Ueberschrift>
                <Liste>
                  {u.andere.map((x) => (
                    <Zeile
                      key={x.zu}
                      feld={x.gelernt ? <Check className="size-6" strokeWidth={2.6} /> : x.feld}
                      titel={x.titel}
                      text={x.text}
                      onClick={() => wechsle(x.zu)}
                    />
                  ))}
                </Liste>
              </>
            )}
          </section>
        )}
        leiste={stift.an ? <Stiftleiste stift={stift} /> : fertig || (zeigen && !dran && n > 0) ? (
          <div className="shrink-0 border-t border-linie bg-grund px-3 pt-2.5 pb-[max(10px,calc(var(--unten)*0.9))]">
            {!fertig ? <Knopf art="haupt" className="w-full" onClick={spieleVor}>Antwort des Gegners</Knopf>
              : zeigen || patzer > 0 ? <Knopf art="haupt" className="w-full" onClick={() => neu(false)}>Aus dem Kopf spielen</Knopf>
                : u.naechste ? <Knopf art="haupt" className="w-full" onClick={() => wechsle(u.naechste!.zu)}>Nächste Variante</Knopf>
                  : <Knopf art="haupt" className="w-full" onClick={() => gehe(u.oben, { ersetzen: true, art: 'zurueck' })}>Zu den Eröffnungen</Knopf>}
          </div>
        ) : (
          <Werkzeugleiste name="Eröffnung">
            <Werkzeug icon={Undo2} text="Zug zurück" disabled={n <= erster || falsch?.aufBrett} onClick={() => { setFalsch(null); setN(Math.max(erster, n - 2)) }} />
            <Werkzeug icon={Eye} text="Zeigen" aktiv={hilfe} disabled={zeigen || hilfe || !dran} onClick={() => { setHilfe(true); setPatzer(patzer + 1) }} />
            <Werkzeug icon={Pencil} text="Zeichnen" onClick={() => stift.setzeAn(true)} />
            <Werkzeug icon={RotateCcw} text={zeigen ? 'Aus dem Kopf' : 'Mit Pfeilen'} onClick={() => neu(!zeigen)} />
          </Werkzeugleiste>
        )}
      />
      <PartieAb offen={partieOffen} onZu={() => setPartieOffen(false)} zuege={zuege} farbe={partieFarbe} onFarbe={setPartieFarbe} />
    </>
  )
}
