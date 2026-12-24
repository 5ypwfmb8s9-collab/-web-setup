// Partien und Sicherungen weitergeben: kopieren, auf dem Handy teilen oder als Datei speichern.

export async function kopiere(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

const alsDatei = (name: string, inhalt: string, art = 'text/plain') => new File([inhalt], name, { type: art })

/** Lässt sich eine Partie auf diesem Gerät teilen? Sonst wird sie als Datei gespeichert. */
export const kannTeilen = () => navigator.canShare?.({ files: [alsDatei('partie.pgn', '*')] }) ?? false

/** Öffnet das Teilen-Menü des Handys, sonst lädt es die Datei herunter. */
export async function teileDatei(name: string, inhalt: string, art?: string): Promise<'geteilt' | 'gespeichert' | 'abgebrochen'> {
  const datei = alsDatei(name, inhalt, art)
  if (navigator.canShare?.({ files: [datei] })) {
    try {
      await navigator.share({ files: [datei], title: name })
      return 'geteilt'
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'abgebrochen'
      // Teilen nicht erlaubt: dann eben als Datei.
    }
  }
  const url = URL.createObjectURL(datei)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return 'gespeichert'
}
