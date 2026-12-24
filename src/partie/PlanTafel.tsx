import { useMemo, type ReactNode } from 'react'
import { BookOpen, Check, Eye, Pause, Play, Swords, TriangleAlert } from 'lucide-react'
import type { Color, Move } from 'chess.js'
import { LinienRaster, ZugBild } from '../bausteine/LinienRaster'
import { besterZug, type Absicht } from '../coach/bester'
import { erklaereFolgezug } from '../coach/folge'
import { begriff, type Niveau } from '../coach/niveau'
import { aussicht, type Kurs } from '../coach/strategie'
import { gewinnVon } from '../engine/gewinn'
import { ideeZu } from '../eroeffnung/ideen'
import { zugInWorten, zugMitGrund } from '../game/notation'
import { Tipphaptik } from '../haptik/Tipphaptik'
import type { PlanText } from '../ki/auftrag'
import { KiFuss } from '../ki/KiFuss'
import type { KiStand } from '../ki/useKiText'
import { wertText, type Ideen } from './ideen'

/**
 * Der Plan des Coachs: wohin es geht und warum, die besten nächsten Züge mit Begründung, wie es
 * weitergeht und was der Gegner vorhat. Alles aus der Stellung und den Varianten von Stockfish.
 */
export function PlanTafel({ fen, kurs, ideen: { ideen, hinweis }, gewaehlt, onIdee, schritt, onSchritt, ich, vorzug, laeuft, onAbspielen, absicht, absichtAn, onAbsicht, eroeffnung, niveau, ki }: {
  fen: string
  kurs: Kurs | null
  ideen: Ideen
  gewaehlt: number
  onIdee: (i: number) => void
  schritt: number
  onSchritt: (n: number) => void
  ich: Color
  vorzug: Move | undefined
  laeuft: boolean
  onAbspielen: () => void
  /** Was der Gegner spielen möchte. */
  absicht: Absicht | null
  /** Liegt der Pfeil dazu gerade auf dem Brett? */
  absichtAn: boolean
  onAbsicht: () => void
  /** Name der Eröffnung, solange sie noch von Bedeutung ist. */
  eroeffnung: string | null
  niveau: Niveau
  /** Text von Claude zu genau diesen Ideen. Was darin fehlt, kommt aus der eigenen Berechnung. */
  ki: KiStand<PlanText>
}) {
  const idee = ideen[gewaehlt]
  const beste = gewaehlt === 0
  const warum = useMemo(() => besterZug(fen, ideen.map((i) => i.zeile), vorzug, kurs), [fen, ideen, vorzug, kurs])
  const index = Math.max(0, schritt - 1)
  const erklaerung = useMemo(
    () => (index === 0 && besterZug(fen, [idee.zeile], vorzug, kurs)?.wirkung) || erklaereFolgezug(idee.folge, index, vorzug, ich),
    [fen, idee, index, vorzug, ich, kurs],
  )
  const ausblick = useMemo(() => aussicht(fen, idee.zeile.pv, ich, vorzug), [fen, idee, ich, vorzug])
  const aktiv = idee.folge[index]
  const ziel = kurs?.ziel
  const kiPlan = beste ? ki.text?.plan : undefined
  const kiZug = beste ? ((schritt === 0 ? ki.text?.bester : undefined) ?? ki.text?.zuege[index]) : ki.text?.andere[gewaehlt]
  const weniger = gewinnVon(ideen[0].zeile) - gewinnVon(idee.zeile)
  const zumZug = schritt > 0 || !beste ? erklaerung : (warum?.wirkung ?? erklaerung)
  const satz = zugMitGrund(aktiv.zug, kiZug ?? zumZug)
  const zusatz = schritt > 0 ? null
    : !beste ? (weniger < 2 ? 'Der Zug ist genauso gut wie die erste Idee.' : `Etwas schwächer als die erste Idee: ${Math.round(weniger)} Prozentpunkte weniger Gewinnchance.`)
      : (warum?.vergleich ?? hinweis)
  const fachwort = begriff([kurs?.zuerst?.warum ?? '', ziel?.titel ?? '', ziel?.warum ?? '', zumZug], niveau)
  const eroeffnungsidee = eroeffnung ? ideeZu(eroeffnung) : null
  // Greift der Gegner genau das an, was gerade zu retten ist, reicht eine Zeile dafür.
  const dasselbe = Boolean(absicht && kurs?.zuerst?.felder.includes(absicht.nach))
  const einzeln = dasselbe ? null : absicht

  return (
    <div className="flex flex-col gap-5">
      {einzeln?.droht && <AbsichtZeile absicht={einzeln} an={absichtAn} onZeige={onAbsicht} />}

      {kurs?.zuerst && (
        <section aria-label="Zuerst" className="flex items-start gap-2.5">
          <TriangleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-weg" />
          <p className="flex-1 text-[16px] leading-[22px]"><b className="font-semibold">{kurs.zuerst.titel}. </b>{dasselbe && absicht?.droht ? absicht.text : kurs.zuerst.warum}</p>
          {dasselbe && <ZeigeKnopf an={absichtAn} onZeige={onAbsicht} />}
        </section>
      )}

      {ziel && (
        <section aria-label="Dein Ziel">
          <p className="text-[15px] leading-[19px] font-medium text-weg">{kurs?.zuerst ? 'Dein Ziel danach' : 'Dein Ziel'}</p>
          <h2 className="text-[23px] leading-[28px] font-semibold">{ziel.titel}</h2>
          <p key={kiPlan ? 'ki' : 'app'} className={`mt-1 text-[16px] leading-[22px] ${kiPlan ? 'ki-text' : ''}`}>{kiPlan ?? ziel.warum}</p>
        </section>
      )}

      <section aria-label="Beste Züge" className="flex flex-col gap-2.5">
        {ideen.length > 1 ? (
          <div role="radiogroup" aria-label="Idee wählen" className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${ideen.length}, minmax(0, 1fr))` }}>
            {ideen.map((x, i) => (
              <button
                key={x.folge[0].uci}
                type="button"
                role="radio"
                aria-checked={i === gewaehlt}
                aria-label={`${i === 0 ? 'Beste Idee' : `${i + 1}. Idee`}: ${zugInWorten(x.folge[0].zug)}, ${wertText(x.zeile)}`}
                onClick={() => onIdee(i)}
                className={`flex min-h-11 items-center justify-center gap-1.5 rounded-[8px] px-1.5 text-[17px] font-medium transition-colors ${i === gewaehlt ? 'bg-karte-hoch shadow-[inset_0_0_0_2px_var(--color-weg)]' : 'bg-karte hover:bg-karte-hoch'}`}
              >
                <ZugBild san={x.folge[0].san} farbe={x.folge[0].farbe} bild="size-[27px]" />
                <span className="text-[14px] font-normal text-leise tabular-nums">{x.zeile.matt !== undefined ? `Matt ${Math.abs(x.zeile.matt)}` : wertText(x.zeile)}</span>
                <Tipphaptik />
              </button>
            ))}
          </div>
        ) : null}
        <p className="min-h-[42px] text-[16px] leading-[22px]" aria-live="polite">
          <b className="font-semibold">{schritt > 0 || !beste ? '' : 'Bester Zug: '}{satz.zug} </b>
          {satz.grund}
          {schritt === 0 && beste && warum?.weiter && !kiZug && ` ${warum.weiter}`}
          {zusatz && !(schritt === 0 && beste && ki.text?.bester) && <span className="text-leise"> {zusatz}</span>}
        </p>
        <LinienRaster folge={idee.folge} ich={ich} schritt={schritt} onSchritt={onSchritt} />
        <button type="button" onClick={onAbspielen} className="flex min-h-10 items-center gap-2 self-start text-[16px] font-medium text-weg">
          {laeuft ? <Pause aria-hidden="true" className="size-[17px]" fill="currentColor" /> : <Play aria-hidden="true" className="size-[17px]" fill="currentColor" />}
          {laeuft ? 'Anhalten' : 'Diese Züge abspielen'}
          <Tipphaptik />
        </button>
      </section>

      {ziel && ziel.schritte.length > 0 && (
        <Abschnitt titel="Schritte zum Ziel">
          <ul className="flex flex-col gap-1.5">
            {ziel.schritte.map((s) => (
              <li key={s.text} className="flex items-start gap-2.5 text-[16px] leading-[22px]">
                {s.erledigt ? <span className="mt-px flex size-5 shrink-0 items-center justify-center rounded-[5px] bg-weg text-tinte"><Check aria-hidden="true" className="size-4" strokeWidth={3.2} /></span> : <span className="mt-px size-5 shrink-0 rounded-[5px] shadow-[inset_0_0_0_1.5px_var(--color-weg)]" />}
                <span className={s.erledigt ? 'text-leise' : ''}>{s.text}{s.erledigt && <span className="sr-only"> (geschafft)</span>}</span>
              </li>
            ))}
          </ul>
          {kurs?.danach && <p className="mt-1.5 text-[16px] leading-[22px] text-leise">Danach: {kurs.danach}</p>}
        </Abschnitt>
      )}

      {ausblick.length > 0 && (
        <Abschnitt titel={`Wohin das in ${Math.ceil(idee.folge.length / 2)} Zügen führt`}>
          <ul className="flex flex-col gap-1.5">
            {ausblick.map((a) => <li key={a} className="text-[16px] leading-[22px]">{a}</li>)}
          </ul>
          <button type="button" onClick={() => onSchritt(idee.folge.length)} className="mt-1 flex min-h-10 items-center gap-2 text-[16px] font-medium text-weg"><Eye aria-hidden="true" className="size-[18px]" />Diese Stellung ansehen<Tipphaptik /></button>
        </Abschnitt>
      )}

      {einzeln && !einzeln.droht && <AbsichtZeile absicht={einzeln} an={absichtAn} onZeige={onAbsicht} />}
      {ki.text?.achtung && <p className="ki-text text-[16px] leading-[22px]"><b className="font-semibold">Achte darauf: </b>{ki.text.achtung}</p>}

      {eroeffnung && (
        <Abschnitt titel={eroeffnung} icon={<BookOpen aria-hidden="true" className="size-[18px] text-leise" />}>
          {eroeffnungsidee ? (
            <>
              <p className="text-[16px] leading-[22px]"><b className="font-semibold">Deine Idee: </b>{eroeffnungsidee[ich]}</p>
              <p className="mt-1 text-[16px] leading-[22px]"><b className="font-semibold">Idee des Gegners: </b>{eroeffnungsidee[ich === 'w' ? 'b' : 'w']}</p>
            </>
          ) : <p className="text-[16px] leading-[22px] text-leise">So heißt die Eröffnung, die ihr spielt.</p>}
        </Abschnitt>
      )}

      {ziel && <p className="text-[16px] leading-[22px]"><b className="font-semibold">Merke dir: </b>{ziel.merke}</p>}
      {fachwort && <p className="text-[15.5px] leading-[21px] text-leise">{fachwort}</p>}
      {ki.phase !== 'aus' && <div className="-mt-3"><KiFuss stand={ki} knopf="Plan von Claude erklären lassen" /></div>}
    </div>
  )
}

function Abschnitt({ titel, icon, children }: { titel: string; icon?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={titel}>
      <h3 className="mb-1.5 flex items-center gap-2 text-[18px] leading-[23px] font-semibold">{icon}{titel}</h3>
      {children}
    </section>
  )
}

function AbsichtZeile({ absicht, an, onZeige }: { absicht: Absicht; an: boolean; onZeige: () => void }) {
  return (
    <section aria-label={absicht.droht ? 'Drohung' : 'Absicht des Gegners'} className="flex items-start gap-2.5">
      <Swords aria-hidden="true" className={`mt-0.5 size-5 shrink-0 ${absicht.droht ? 'text-schlecht' : 'text-leise'}`} />
      <p className="flex-1 text-[16px] leading-[22px]">{absicht.text}</p>
      <ZeigeKnopf an={an} onZeige={onZeige} />
    </section>
  )
}

/** Legt den Zug des Gegners als Pfeil aufs Brett. */
function ZeigeKnopf({ an, onZeige }: { an: boolean; onZeige: () => void }) {
  return <button type="button" aria-pressed={an} onClick={onZeige} className="-my-2.5 min-h-11 shrink-0 pl-2 text-[16px] font-medium text-weg">{an ? 'Ausblenden' : 'Zeigen'}<Tipphaptik /></button>
}
