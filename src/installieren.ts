// Installation als App. Android und Desktop-Chrome bieten dafür einen eigenen Dialog an,
// auf dem iPhone geht es nur über das Teilen-Menü von Safari.
import { useSyncExternalStore } from 'react'

interface InstallierEreignis extends Event {
  prompt: () => Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let ereignis: InstallierEreignis | null = null
const hoerer = new Set<() => void>()

function setze(e: InstallierEreignis | null) {
  ereignis = e
  for (const f of hoerer) f()
}

/** Einmal beim Start aufrufen: Das Angebot des Browsers kommt früh und nur einmal. */
export function installierenVorbereiten(): void {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    setze(e as InstallierEreignis)
  })
  window.addEventListener('appinstalled', () => setze(null))
}

/** Öffnet den Dialog des Browsers. */
export async function installiere(): Promise<void> {
  const e = ereignis
  if (!e) return
  await e.prompt()
  // Das Angebot gilt nur einmal, egal wie die Antwort ausfällt.
  setze(null)
}

export function useInstallierbar(): boolean {
  return useSyncExternalStore(
    (f) => {
      hoerer.add(f)
      return () => hoerer.delete(f)
    },
    () => ereignis !== null,
  )
}

export function laeuftAlsApp(): boolean {
  return matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true
}

/** iPads melden sich als Mac, haben aber einen Touchscreen. */
export function istIos(): boolean {
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes('Mac') && navigator.maxTouchPoints > 1)
}
