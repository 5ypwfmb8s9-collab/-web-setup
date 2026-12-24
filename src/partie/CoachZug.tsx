import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { CircleQuestionMark, Eye, EyeOff, Lightbulb } from 'lucide-react'
import type { Color, Move } from 'chess.js'
import { Denkpunkte } from '../bausteine/Denkpunkte'
import { Fehlergrenze } from '../bausteine/Fehlergrenze'
import { LinienRaster, ZugBild } from '../bausteine/LinienRaster'
import { Zugsymbol } from '../brett/Zugsymbol'
import { SCHLECHT, type Zugurteil } from '../coach/einstufung'
import { erklaereFolgezug, folgezuege, type Folgezug } from '../coach/folge'
import { KATEGORIEN } from '../coach/kategorien'
import type { Niveau } from '../coach/niveau'
import { analyseGegnerzug, faktenZumZug, textZumGegnerzug, textZumZug, zahlenText } from '../coach/texte'
import { grundZu } from '../eroeffnung/gruende'
import { uciVon, zugMitGrund } from '../game/notation'
import { Tipphaptik } from '../haptik/Tipphaptik'
import type { ZugText } from '../ki/auftrag'
import { KiFuss } from '../ki/KiFuss'
import type { KiStand } from '../ki/useKiText'
import type { Vorschau } from './vorschau'
import { Zeichenerklaerung } from './Zeichenerklaerung'

const KEINE_FOLGE: Folgezug[] = []

interface Eigenschaften {
  zuege: Move[]
  urteile: (Zugurteil | null)[]
  /** Halbzug, der besprochen wird. */
  index: number
  ich: Color
  niveau: Niveau
  vorschau: Vorschau | null
  /** Zeigt eine Fortsetzung auf dem Brett. */
  onZeige: (folge: Folgezug[], schritt: number) => void
  onZu: () => void
  /** Text von Claude. Was darin fehlt, kommt aus der eigenen Berechnung. */
  ki?: KiStand<ZugText>
  /** Die Bewertung dieses Zugs kommt noch. */
  rechnetNoch?: boolean
  /** So viele Halbzüge standen beim Start der Partie schon fest. */
  vorgabe?: number
  /** In der Analyse darf auch die Widerlegung gegnerischer Fehler zu sehen sein. */
  nachDerPartie?: boolean
}

/** Rückblick auf einen Zug: Bewertung, Gründe, bessere Alternative, Lernhinweis und die Antwort des Gegners. */
export function CoachZug(e: Eigenschaften) {
  // Scheitert eine Erklärung, fehlt nur sie. Brett und Partie bleiben bedienbar.
  return (
    <Fehlergrenze neuBei={`${e.index}/${e.zuege.length}/${Boolean(e.urteile[e.index])}`} ersatz={<p className="text-[16px] leading-[22px] text-leise">Zu diesem Zug gibt es gerade keine Erklärung.</p>}>
      <Besprechung {...e} />
    </Fehlergrenze>
  )
}

function Besprechung({ zuege, urteile, index, ich, niveau, vorschau, onZeige, onZu, ki, rechnetNoch = false, vorgabe = 0, nachDerPartie = false }: Eigenschaften) {
  const [erklaerung, setErklaerung] = useState(false)
  const kiText = ki?.text ?? null
  const zug = zuege[index]
  const urteil = urteile[index]
  const davor = zuege[index - 1]
  const eigener = zug.color === ich
  const ausEroeffnung = !urteil && index < vorgabe
  const bisher = urteile[index - 1]?.theorie
  const text = useMemo(
    () => (urteil && eigener ? textZumZug(zug.before, uciVon(zug), urteil, { vorzug: davor, niveau, bisher }) : null),
    [zug, urteil, davor, eigener, niveau, bisher],
  )
  const antwort = eigener ? zuege[index + 1] : zug
  const antwortUrteil = (eigener ? urteile[index + 1] : urteil) ?? null
  const antwortVorzug = eigener ? zug : davor
  const antwortText = useMemo(
    () => (antwort ? textZumGegnerzug(antwort.before, uciVon(antwort), antwortUrteil, { vorzug: antwortVorzug, bisher: eigener ? urteil?.theorie : bisher }) : ''),
    [antwort, antwortUrteil, antwortVorzug, eigener, urteil, bisher],
  )
  const gegner = useMemo(
    () => (nachDerPartie && antwort && antwortUrteil ? analyseGegnerzug(antwort.before, uciVon(antwort), antwortUrteil, antwortVorzug) : null),
    [nachDerPartie, antwort, antwortUrteil, antwortVorzug],
  )
  // Die Texte bestehen aus dem Grund und dem, was danach kommt. Claude ersetzt beides zusammen.
  const [grund, ...weitere] = text?.warum ?? []

  return (
    <div className="flex flex-col gap-4">
      {eigener ? (
        <section aria-label="Dein Zug">
          <Kopfzeile zug={zug} urteil={urteil} rechnetNoch={rechnetNoch && !ausEroeffnung} ausEroeffnung={ausEroeffnung} onErklaerung={() => setErklaerung(true)} />
          <div className={`mt-1.5 flex flex-col gap-1 text-[16px] leading-[22px] ${!urteil && rechnetNoch && !ausEroeffnung ? 'erst-nach-warten' : ''}`}>
            {!urteil ? (
              <p>{ausEroeffnung ? `Damit hat die Partie begonnen. ${grundZu(zuege.slice(0, index + 1), ich)}` : rechnetNoch ? faktenZumZug(zug.before, uciVon(zug), davor) : `Stockfish hat diesen Zug nicht bewertet. ${faktenZumZug(zug.before, uciVon(zug), davor)}`}</p>
            ) : kiText?.urteil ? (
              <p className="ki-text">{text?.einstieg} {kiText.urteil}</p>
            ) : (
              <>
                <p>{text?.einstieg} {grund}</p>
                {weitere.map((w) => <p key={w}>{w}</p>)}
              </>
            )}
            {nachDerPartie && urteil && <p className="text-[15px] leading-[20px] text-leise">{zahlenText(urteil, 'Deine')}</p>}
            {urteil && index < vorgabe && <p className="text-[15px] leading-[20px] text-leise">Mit diesem Zug hat die Partie begonnen.{SCHLECHT.includes(urteil.bewertung) && ' Er zählt nicht zu deinen Fehlern.'}</p>}
          </div>
          {text?.besser && urteil && (
            <Alternative
              titel="Bessere Alternative"
              fen={zug.before}
              folge={urteil.besteFolge}
              san={text.besser.san}
              text={kiText?.besser ?? text.besser.text}
              vonKi={Boolean(kiText?.besser)}
              ich={ich}
              davor={davor}
              vorschau={vorschau}
              onZeige={onZeige}
              onZu={onZu}
            />
          )}
          {(kiText?.merksatz ?? text?.lernhinweis) && (
            <Lernhinweis vonKi={Boolean(kiText?.merksatz)}>{kiText?.merksatz ?? text?.lernhinweis}</Lernhinweis>
          )}
        </section>
      ) : (
        nachDerPartie && <Kopfzeile zug={zug} urteil={urteil} rechnetNoch={false} vonStockfish onErklaerung={() => setErklaerung(true)} />
      )}
      {antwort && (
        <section aria-label="Zug von Stockfish" className={eigener ? 'border-t border-linie pt-3.5' : ''}>
          {(eigener || !nachDerPartie) && (
            <div className="flex items-center gap-2">
              <h3 className="text-[18px] leading-6 font-semibold">{eigener ? 'Antwort von Stockfish' : 'Zug von Stockfish'}</h3>
              <ZugBild san={antwort.san} farbe={antwort.color} className="text-[17px]" bild="size-6" />
              {antwortUrteil && <Zugsymbol art={antwortUrteil.bewertung} className="size-[18px]" />}
            </div>
          )}
          <p key={kiText?.gegner ? 'ki' : 'app'} className={`mt-0.5 text-[16px] leading-[22px] text-text ${kiText?.gegner ? 'ki-text' : ''}`}>{kiText?.gegner ?? antwortText}</p>
          {!eigener && nachDerPartie && urteil && <p className="mt-1 text-[15px] leading-[20px] text-leise">{zahlenText(urteil, 'Seine')}</p>}
          {gegner?.chance && antwortUrteil && (
            <Alternative titel={eigener ? 'Deine Chance' : 'So nutzt du das aus'} fen={antwort.after} folge={antwortUrteil.folge} san={gegner.chance.san} text={gegner.chance.text} ich={ich} davor={antwort} vorschau={vorschau} onZeige={onZeige} onZu={onZu} />
          )}
          {!eigener && gegner?.besser && antwortUrteil && (
            <Alternative titel="Besser für Stockfish" fen={antwort.before} folge={antwortUrteil.besteFolge} san={gegner.besser.san} text={gegner.besser.text} ich={ich} davor={davor} vorschau={vorschau} onZeige={onZeige} onZu={onZu} />
          )}
          {!eigener && gegner?.lernhinweis && <Lernhinweis vonKi={false}>{gegner.lernhinweis}</Lernhinweis>}
        </section>
      )}
      {ki && eigener && <div className="-mt-2"><KiFuss stand={ki} /></div>}
      <Zeichenerklaerung offen={erklaerung} onZu={() => setErklaerung(false)} />
    </div>
  )
}

/** Bewertung mit Symbol und Name, daneben der gespielte Zug mit seinem Schachzeichen. */
function Kopfzeile({ zug, urteil, rechnetNoch, ausEroeffnung, vonStockfish, onErklaerung }: { zug: Move; urteil: Zugurteil | null; rechnetNoch: boolean; ausEroeffnung?: boolean; vonStockfish?: boolean; onErklaerung: () => void }) {
  const kategorie = urteil && KATEGORIEN[urteil.bewertung]
  return (
    <div className="flex items-center gap-2.5">
      {/* Meist steht das Urteil nach einem Augenblick. Nur wer länger wartet, soll lesen, dass geprüft wird. Sonst blitzt der Satz bloß auf. */}
      <div role="status" className={`flex min-w-0 items-center gap-2.5 ${!urteil && rechnetNoch ? 'erst-nach-warten' : ''}`}>
        {urteil ? <Zugsymbol art={urteil.bewertung} stumm className="size-[31px] shrink-0" /> : rechnetNoch && <span className="flex w-[29px] shrink-0 justify-center text-leise"><Denkpunkte /></span>}
        <h2 className="text-[23px] leading-7 font-semibold">{kategorie?.name ?? (rechnetNoch ? 'Stockfish prüft deinen Zug' : ausEroeffnung ? 'Eröffnung' : 'Ohne Bewertung')}</h2>
      </div>
      {kategorie && (
        <button type="button" onClick={onErklaerung} aria-label="Was bedeuten die Zeichen?" className="-my-2.5 -ml-3 flex size-11 shrink-0 items-center justify-center rounded-full text-matt hover:text-text">
          <CircleQuestionMark aria-hidden="true" className="size-[18px]" />
          <Tipphaptik />
        </button>
      )}
      <span className="ml-auto flex shrink-0 items-center gap-1 text-[18px] font-medium">
        {vonStockfish && <span className="text-[14px] font-normal text-leise">Stockfish</span>}
        <ZugBild san={zug.san} farbe={zug.color} bild="size-[27px]" />
        {kategorie?.zeichen}
      </span>
    </div>
  )
}

function Lernhinweis({ children, vonKi }: { children: ReactNode; vonKi: boolean }) {
  return (
    <p className={`mt-2.5 flex gap-2.5 text-[16px] leading-[22px] ${vonKi ? 'ki-text' : ''}`}>
      <Lightbulb aria-hidden="true" className="mt-px size-5 shrink-0 text-weg" />
      <span><b className="font-semibold">Lernhinweis: </b>{children}</span>
    </p>
  )
}

/** Ein stärkerer Zug mit Begründung. „Zeigen“ spielt die Fortsetzung auf dem Brett. */
function Alternative({ titel, fen, folge: uci, san, text, vonKi, ich, davor, vorschau, onZeige, onZu }: {
  titel: string
  fen: string
  folge: string[]
  san: string
  text: string
  vonKi?: boolean
  ich: Color
  davor: Move | undefined
  vorschau: Vorschau | null
  onZeige: (folge: Folgezug[], schritt: number) => void
  onZu: () => void
}) {
  const folge = useMemo(() => (uci.length > 0 ? folgezuege(fen, uci) : KEINE_FOLGE), [fen, uci])
  const aktiv = vorschau !== null && vorschau.folge === folge ? vorschau : null
  const schritt = aktiv ? Math.max(1, aktiv.schritt) : 0
  // Auf kleinen Bildschirmen läge die aufgeklappte Tabelle sonst unter dem Rand.
  const kasten = useRef<HTMLDivElement>(null)
  const offen = aktiv !== null
  useEffect(() => {
    if (offen) kasten.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [offen])
  if (!folge[0]) return null
  const satz = zugMitGrund(folge[Math.max(0, schritt - 1)].zug, erklaereFolgezug(folge, Math.max(0, schritt - 1), davor, ich))
  return (
    <div ref={kasten} className={`mt-2.5 scroll-my-3 rounded-[10px] ${aktiv ? 'bg-karte/60 p-2' : ''}`}>
      <button
        type="button"
        onClick={() => (aktiv ? onZu() : onZeige(folge, 1))}
        aria-expanded={offen}
        className="flex w-full items-center gap-3 rounded-[10px] bg-karte px-3 py-2 text-left transition-colors hover:bg-karte-hoch"
      >
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-1.5 text-[17px] leading-6 font-semibold">{titel} <ZugBild san={san} farbe={folge[0].farbe} /></span>
          <span key={vonKi ? 'ki' : 'app'} className={`mt-px block text-[15.5px] leading-[21px] text-text ${vonKi ? 'ki-text' : ''}`}>{text}</span>
        </span>
        <span className="flex shrink-0 items-center gap-1.5 text-[16px] font-medium text-weg">
          {aktiv ? <EyeOff aria-hidden="true" className="size-[18px]" /> : <Eye aria-hidden="true" className="size-[18px]" />}
          {aktiv ? 'Schließen' : 'Zeigen'}
        </span>
        <Tipphaptik />
      </button>
      {aktiv && (
        <div className="mt-2 flex flex-col gap-2">
          <LinienRaster folge={folge} ich={ich} schritt={schritt} onSchritt={(n) => onZeige(folge, n)} />
          <p className="text-[16px] leading-[22px] text-text" aria-live="polite">
            <b className="font-semibold text-text">{satz.zug} </b>
            {satz.grund}
          </p>
        </div>
      )}
    </div>
  )
}
