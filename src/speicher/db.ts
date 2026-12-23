// Lokale Speicherung in IndexedDB. Kein Server: Partien, Aufgaben und Fortschritt bleiben im Browser.
//
// Auf dem iPhone reißt die Verbindung zur Datenbank manchmal ab, wenn die App im Hintergrund war
// (WebKit-Fehler 197050, 273827 und 309386). Deshalb bekommt jeder Zugriff eine Frist und bei einem
// Fehler eine neue Verbindung. Als gespeichert gilt etwas erst, wenn die Datenbank es bestätigt hat.

export type Speicher = 'partien' | 'aktivitaeten' | 'einstellungen'

const NAME = 'zentrum'
const VERSION = 1
/** So lange darf die Datenbank zum Öffnen und für einen Zugriff brauchen. */
const FRIST_OEFFNEN = 2000
const FRIST_ZUGRIFF = 5000
/** Pausen vor den Versuchen in Millisekunden. */
const VERSUCHE = [0, 120, 600]

let datenbank: Promise<IDBDatabase> | null = null

function mitFrist<T>(arbeit: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const uhr = setTimeout(() => reject(new Error('Die Datenbank antwortet nicht.')), ms)
    arbeit.then(resolve, reject).finally(() => clearTimeout(uhr))
  })
}

/** Vergisst die Verbindung. Der nächste Zugriff öffnet eine neue. */
function trenne(alt: Promise<IDBDatabase> | null) {
  if (!alt || datenbank !== alt) return
  datenbank = null
  // Kommt eine hängende Verbindung doch noch, braucht sie niemand mehr.
  void alt.then((db) => db.close()).catch(() => undefined)
}

function oeffnen(): Promise<IDBDatabase> {
  if (datenbank) return datenbank
  const neu = new Promise<IDBDatabase>((resolve, reject) => {
    const anfrage = indexedDB.open(NAME, VERSION)
    anfrage.onupgradeneeded = () => {
      const db = anfrage.result
      if (!db.objectStoreNames.contains('partien')) db.createObjectStore('partien', { keyPath: 'id' })
      if (!db.objectStoreNames.contains('aktivitaeten')) {
        db.createObjectStore('aktivitaeten', { keyPath: 'id', autoIncrement: true })
      }
      if (!db.objectStoreNames.contains('einstellungen')) {
        db.createObjectStore('einstellungen', { keyPath: 'name' })
      }
    }
    anfrage.onsuccess = () => {
      const db = anfrage.result
      db.onclose = () => trenne(neu)
      db.onversionchange = () => trenne(neu)
      resolve(db)
    }
    anfrage.onerror = () => reject(anfrage.error)
  })
  datenbank = neu
  return neu
}

async function einVersuch<T>(store: Speicher, modus: IDBTransactionMode, ausfuehren: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const verbindung = oeffnen()
  try {
    const db = await mitFrist(verbindung, FRIST_OEFFNEN)
    return await mitFrist(new Promise<T>((resolve, reject) => {
      // „strict“: Bestätigt wird erst, was wirklich auf dem Gerät steht, nicht nur im Zwischenspeicher.
      const tx = db.transaction(store, modus, modus === 'readwrite' ? { durability: 'strict' } : undefined)
      const req = ausfuehren(tx.objectStore(store))
      tx.oncomplete = () => resolve(req.result)
      tx.onerror = () => reject(tx.error ?? req.error)
      tx.onabort = () => reject(tx.error ?? new Error('Die Datenbank hat abgebrochen.'))
    }), FRIST_ZUGRIFF)
  } catch (e) {
    trenne(verbindung)
    throw e
  }
}

async function anfrage<T>(store: Speicher, modus: IDBTransactionMode, ausfuehren: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  let fehler: unknown
  for (const pause of VERSUCHE) {
    if (pause) await new Promise((r) => setTimeout(r, pause))
    try {
      return await einVersuch(store, modus, ausfuehren)
    } catch (e) {
      fehler = e
    }
  }
  throw fehler
}

/**
 * Speichert einen Datensatz. Mit keyPath wird der Schlüssel aus dem Datensatz genommen. Eine Funktion
 * liefert ihn erst beim Schreiben. So schreibt ein später Versuch nie einen älteren Stand über einen neuen.
 */
export function speichere<T extends object>(store: Speicher, wert: T | (() => T)): Promise<IDBValidKey> {
  return anfrage(store, 'readwrite', (s) => s.put(typeof wert === 'function' ? (wert as () => T)() : wert))
}

/** Speichert viele Datensätze in einem Zug: ganz oder gar nicht. */
export async function speichereAlle<T extends object>(store: Speicher, werte: T[]): Promise<void> {
  if (werte.length > 0) await anfrage(store, 'readwrite', (s) => werte.map((w) => s.put(w)).at(-1)!)
}

export function alle<T>(store: Speicher): Promise<T[]> {
  return anfrage<T[]>(store, 'readonly', (s) => s.getAll())
}

export function lese<T>(store: Speicher, schluessel: IDBValidKey): Promise<T | undefined> {
  return anfrage<T | undefined>(store, 'readonly', (s) => s.get(schluessel))
}

export function loesche(store: Speicher, schluessel: IDBValidKey): Promise<undefined> {
  return anfrage<undefined>(store, 'readwrite', (s) => s.delete(schluessel))
}

let gebeten = false

/** Ohne diese Bitte darf der Browser die Daten löschen, wenn der Platz knapp wird. */
export async function bitteUmDauer(): Promise<void> {
  if (gebeten) return
  gebeten = true
  try {
    if (!(await navigator.storage?.persisted?.())) await navigator.storage?.persist?.()
  } catch {
    // Dann bleibt es beim gewöhnlichen Speicher.
  }
}
