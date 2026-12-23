import { useEffect, useMemo, useRef } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import type { Color, Move } from 'chess.js'
import { Denkpunkte } from '../bausteine/Denkpunkte'
import { LinienRaster, ZugBild } from '../bausteine/LinienRaster'
import { Zugsymbol } from '../brett/Zugsymbol'
import type { Zugurteil } from '../coach/einstufung'
import { erklaereFolgezug, folgezuege, textZumGegnerzug, textZumZug, type Folgezug } from '../coach/texte'
import { uciVon, zugInWorten } from '../game/notation'
import type { ZugText } from '../ki/auftrag'
import { KiFuss } from '../ki/KiFuss'
import type { KiStand } from '../ki/useKiText'
import type { Vorschau } from './vorschau'

/** Rückblick auf einen Zug: Einstufung, Gründe, besserer Zug und die Antwort des Gegners. */
export function CoachZug({ zuege, urteile, index, ich, vorschau, onZeige, onZu, ki }: {
  zuege: Move[]
  urteile: (Zugurteil | null)[]
  /** Halbzug, der besprochen wird. */
  index: number
  ich: Color
  vorschau: Vorschau | null
  /** Zeigt eine Fortsetzung auf dem Brett. */
  onZeige: (folge: Folgezug[], schritt: number) => void
  onZu: () => void
  /** Text von Claude. Was darin fehlt, kommt aus der eigenen Berechnung. */
  ki?: KiStand<ZugText>
}) {
  const kiText = ki?.text ?? null
  const zug = zuege[index]
  const urteil = urteile[index]
  const davor = zuege[index - 1]
  const eigener = zug.color === ich
  const text = useMemo(() => (urteil && eigener ? textZumZug(zug.before, uciVon(zug), urteil, davor) : null), [zug, urteil, davor, eigener])
  const antwort = eigener ? zuege[index + 1] : zug
  const antwortUrteil = eigener ? urteile[index + 1] : urteil
  const antwortText = useMemo(
    () => (antwort ? textZumGegnerzug(antwort.before, uciVon(antwort), antwortUrteil ?? null, eigener ? zug : davor) : ''),
    [antwort, antwortUrteil, eigener, zug, davor],
  )
  const besser = text?.besser ?? null
  const folge = useMemo(() => (besser && urteil ? folgezuege(zug.before, urteil.besteFolge) : []), [besser, urteil, zug])
  const aktiv = vorschau?.folge === folge ? vorschau : null
  const schritt = aktiv ? Math.max(1, aktiv.schritt) : 0
  // Auf kleinen Bildschirmen läge die aufgeklappte Tabelle sonst unter dem Rand.
  const kasten = useRef<HTMLDivElement>(null)
  const offen = aktiv !== null
  useEffect(() => {
    if (offen) kasten.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [offen])

  return (
    <div className="flex flex-col gap-3">
      {eigener && (
        <section>
          <div className="flex items-center gap-2.5" role="status">
            {urteil ? <Zugsymbol art={urteil.bewertung} stumm className="size-[27px] shrink-0" /> : <span className="flex size-[27px] items-center justify-center text-leise"><Denkpunkte /></span>}
            <h2 className="flex-1 text-[17px] leading-6 font-semibold">{text ? text.titel : 'Stockfish prüft deinen Zug'}</h2>
            <ZugBild san={zug.san} farbe={zug.color} className="text-[15px] text-leise" />
          </div>
          {text && text.warum.length > 0 && (
            <div className="mt-1.5 flex flex-col gap-1 text-[15px] leading-[21px]">
              {kiText?.urteil ? <p className="ki-text">{kiText.urteil}</p> : text.warum.map((w) => <p key={w}>{w}</p>)}
            </div>
          )}
          {besser && (
            <div ref={kasten} className={`mt-2.5 scroll-my-3 rounded-[11px] ${aktiv ? 'bg-[#212121] p-2' : ''}`}>
              <button
                type="button"
                onClick={() => (aktiv ? onZu() : onZeige(folge, 1))}
                aria-expanded={aktiv !== null}
                className="flex w-full items-center gap-3 rounded-[11px] bg-karte px-3 py-2 text-left transition-colors hover:bg-karte-hoch"
              >
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1 text-[15px] font-semibold">Besser war <ZugBild san={besser.san} farbe={zug.color} /></span>
                  <span key={kiText?.besser ? 'ki' : 'app'} className={`mt-px block text-[14px] leading-[19px] text-[#c4c4c4] ${kiText?.besser ? 'ki-text' : ''}`}>{kiText?.besser ?? besser.text}</span>
                </span>
                <span className="flex shrink-0 items-center gap-1.5 text-[14px] text-orange">
                  {aktiv ? <EyeOff aria-hidden="true" className="size-[18px]" /> : <Eye aria-hidden="true" className="size-[18px]" />}
                  {aktiv ? 'Schließen' : 'Zeigen'}
                </span>
              </button>
              {aktiv && (
                <div className="mt-2 flex flex-col gap-2">
                  <LinienRaster folge={folge} ich={ich} schritt={schritt} onSchritt={(n) => onZeige(folge, n)} />
                  <p className="text-[15px] leading-[21px] text-[#d0d0d0]" aria-live="polite">
                    <b className="font-semibold text-text">{zugInWorten(folge[schritt - 1].zug)}. </b>
                    {erklaereFolgezug(folge, schritt - 1, davor)}
                  </p>
                </div>
              )}
            </div>
          )}
        </section>
      )}
      {antwort && (
        <section className={eigener ? 'border-t-[0.5px] border-linie pt-2.5' : ''}>
          <div className="flex items-center gap-2">
            <h3 className="text-[15px] font-semibold">{eigener ? 'Antwort von Stockfish' : 'Zug von Stockfish'}</h3>
            <ZugBild san={antwort.san} farbe={antwort.color} className="text-[15px]" />
            {antwortUrteil && <Zugsymbol art={antwortUrteil.bewertung} className="size-[18px]" />}
          </div>
          <p key={kiText?.gegner ? 'ki' : 'app'} className={`mt-0.5 text-[15px] leading-[21px] text-[#d0d0d0] ${kiText?.gegner ? 'ki-text' : ''}`}>{kiText?.gegner ?? antwortText}</p>
        </section>
      )}
      {kiText?.merksatz && <p className="ki-text border-t-[0.5px] border-linie pt-2.5 text-[15px] leading-[21px]"><b className="font-semibold text-orange">Merke dir: </b>{kiText.merksatz}</p>}
      {ki && eigener && <div className="-mt-2"><KiFuss stand={ki} /></div>}
    </div>
  )
}
