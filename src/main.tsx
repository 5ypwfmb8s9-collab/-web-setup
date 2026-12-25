import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { ursprungMerken } from './bausteine/bewegung'
import { figurenVorladen } from './brett/figuren'
import { netzStarten } from './engine/netzLader'
import { tippenSpuerbarMachen } from './haptik/haptik'
import { installierenVorbereiten, laeuftAlsApp } from './installieren'
import { navigationStarten } from './navigation'
import { partie } from './partie/laufend'
import { speicherStarten, wennGeladen } from './speicher/dauerhaft'
import { bitteUmDauer } from './speicher/db'
import { einstellung } from './speicher/einstellungen'
import { tonFreischalten } from './ton/ton'

// Nach einer neuen Fassung gibt es die Dateien der alten auf dem Server nicht mehr. Fehlt eine beim
// Nachladen, hilft ein Neustart. Einmal je Minute genügt, damit daraus keine Schleife wird.
window.addEventListener('vite:preloadError', (e) => {
  const zuletzt = Number(sessionStorage.getItem('neu-geladen') ?? 0)
  if (Date.now() - zuletzt < 60_000 || !navigator.onLine) return
  e.preventDefault()
  sessionStorage.setItem('neu-geladen', String(Date.now()))
  location.reload()
})

// Offline-Betrieb: Service Worker nur im fertigen Build, nicht während der Entwicklung.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL }).catch(() => {
      // Ohne Service Worker läuft die App trotzdem, nur ohne Offline-Betrieb.
    })
  })
}

installierenVorbereiten()
tonFreischalten()
tippenSpuerbarMachen()
ursprungMerken()
navigationStarten()
figurenVorladen()

/** Setzt die Partie vom letzten Mal aufs Brett. Gerechnet wird erst, wenn sie zu sehen ist. */
function ladeOffenePartie() {
  const offen = einstellung('laufendePartie')
  if (offen && partie.zustand() === null) partie.lade(offen, false)
}

// Erst die gespeicherten Daten, dann die Anzeige: So springt beim Start nichts um. Nur wenn die Datenbank
// hängt, geht es ohne sie los, und der Rest kommt nach.
void speicherStarten().then(() => {
  if (laeuftAlsApp()) void bitteUmDauer()
  netzStarten()
  ladeOffenePartie()
  wennGeladen(ladeOffenePartie)
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
})
