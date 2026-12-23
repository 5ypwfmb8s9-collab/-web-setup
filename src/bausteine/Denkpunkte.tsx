/** Drei pulsierende Punkte: Es wird gerechnet. */
export function Denkpunkte({ className }: { className?: string }) {
  return (
    <span aria-hidden="true" className={`inline-flex gap-[3px] ${className ?? ''}`}>
      {[0, 1, 2].map((i) => <span key={i} className="denkpunkt size-[5px] rounded-full bg-current" style={{ animationDelay: `${i * 160}ms` }} />)}
    </span>
  )
}
