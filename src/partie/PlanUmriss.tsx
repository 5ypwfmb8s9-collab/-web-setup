/** Eine Zeile Text als Balken. `hoch` ist die Höhe der Zeile, damit später nichts springt. */
function Balken({ hoch, breit, dick = 11 }: { hoch: number; breit: string; dick?: number }) {
  return <span className="flex items-center" style={{ height: hoch }}><span className="rounded-[5px] bg-karte" style={{ width: breit, height: dick }} /></span>
}

/** Der Umriss der PlanTafel, solange Stockfish noch rechnet: Ziel, drei Ideen, Begründung und die nächsten Züge. */
export function PlanUmriss() {
  return (
    <div className="flex flex-col gap-5">
      <div>
        <Balken hoch={19} breit="66px" />
        <Balken hoch={28} breit="64%" dick={18} />
        <span className="mt-1 block"><Balken hoch={22} breit="100%" /><Balken hoch={22} breit="76%" /></span>
      </div>
      <div className="flex flex-col gap-2.5">
        <div className="grid grid-cols-3 gap-1.5">{[0, 1, 2].map((i) => <span key={i} className="h-11 rounded-[8px] bg-karte" />)}</div>
        <div><Balken hoch={22} breit="94%" /><Balken hoch={22} breit="52%" /></div>
        <div className="grid grid-cols-[auto_repeat(5,minmax(0,1fr))] gap-px">
          {['Du', 'Gegner'].map((wer) => [
            <span key={wer} className="pr-2.5 text-[14.5px] text-transparent">{wer}</span>,
            ...[0, 1, 2, 3, 4].map((i) => <span key={wer + i} className="h-10 bg-karte" />),
          ])}
        </div>
      </div>
    </div>
  )
}
