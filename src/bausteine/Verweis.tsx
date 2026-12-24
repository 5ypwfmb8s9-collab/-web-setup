import type { ComponentPropsWithoutRef, MouseEvent } from 'react'
import { Tipphaptik } from '../haptik/Tipphaptik'
import { gehe } from '../navigation'

interface VerweisProps extends Omit<ComponentPropsWithoutRef<'a'>, 'href' | 'onClick'> {
  zu: string
  /** Statt die Seite einfach zu öffnen, zum Beispiel um auf ihr nach oben zu rollen. */
  onGehe?: () => void
}

/** Link auf eine Seite der App. Beim Antippen ist er zu spüren, und die Seite kommt mit einem Übergang. */
export function Verweis({ zu, onGehe, children, ...rest }: VerweisProps) {
  function folge(e: MouseEvent) {
    // Einen neuen Tab öffnet der Browser selbst.
    if (e.metaKey || e.ctrlKey || e.shiftKey) return
    // Trifft der Finger auf dem iPhone den unsichtbaren Schalter, darf ihn nichts am Umlegen hindern, sonst
    // klopft es nicht. Dem Link folgt der Browser dann von sich aus nicht mehr.
    if (!(e.target as Element).closest('.tipphaptik')) e.preventDefault()
    if (onGehe) onGehe()
    else gehe(zu)
  }
  return (
    <a {...rest} href={`#${zu}`} onClick={folge}>
      {children}
      <Tipphaptik />
    </a>
  )
}
