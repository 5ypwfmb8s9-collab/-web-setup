import { useState, type ReactNode } from 'react'

/**
 * Zeigt den Umriss dessen, was gleich kommt. Ist der Inhalt da, verblasst der Umriss, während der Inhalt an derselben
 * Stelle erscheint. War er von Anfang an da, steht er einfach da. `ansage` hört nur, wer die Seite vorgelesen bekommt.
 */
export function Uebergabe({ da, umriss, ansage, children }: { da: boolean; umriss: ReactNode; ansage: string; children: ReactNode }) {
  const [gewartet, setGewartet] = useState(!da)
  if (!da && !gewartet) setGewartet(true)
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] *:[grid-area:1/1]">
      {da && <div className={gewartet ? 'uebergabe-rein' : undefined}>{children}</div>}
      {gewartet && (
        <div aria-hidden="true" className={da ? 'uebergabe-raus' : 'umriss'} onAnimationEnd={(e) => { if (da && e.target === e.currentTarget) setGewartet(false) }}>{umriss}</div>
      )}
      {!da && <p role="status" className="sr-only">{ansage}</p>}
    </div>
  )
}
