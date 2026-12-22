// Lokale Speicherung in IndexedDB. Kein Server: Partien, Aufgaben und Fortschritt bleiben im Browser.

export type Speicher = 'partien' | 'aktivitaeten' | 'einstellungen'

const NAME = 'zentrum'
const VERSION = 1
let datenbank: Promise<IDBDatabase> | null = null

function oeffnen(): Promise<IDBDatabase> {
  if (!datenbank) {
    datenbank = new Promise((resolve, reject) => {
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
      anfrage.onsuccess = () => resolve(anfrage.result)
      anfrage.onerror = () => {
        datenbank = null
        reject(anfrage.error)
      }
    })
  }
  return datenbank
}

function anfrage<T>(
  store: Speicher,
  modus: IDBTransactionMode,
  ausfuehren: (s: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return oeffnen().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(store, modus)
        const req = ausfuehren(tx.objectStore(store))
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error)
      }),
  )
}

/** Speichert einen Datensatz. Mit keyPath wird der Schlüssel aus dem Datensatz genommen. */
export function speichere<T>(store: Speicher, wert: T): Promise<IDBValidKey> {
  return anfrage(store, 'readwrite', (s) => s.put(wert))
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
