/**
 * Liest aus einem JSON-Text, der noch ankommt, alles, was schon vollständig ist.
 * Angefangene Werte fehlen im Ergebnis, damit nie ein halber Satz auf dem Bildschirm steht.
 */
export function fertigeWerte(text: string): Record<string, unknown> {
  const start = text.indexOf('{')
  if (start < 0) return {}
  const offen: string[] = []
  let schnitt = -1
  let klammern = ''
  let schluessel = false
  const fertigBis = (n: number) => {
    schnitt = n
    klammern = [...offen].reverse().join('')
  }
  lauf: for (let i = start; i < text.length; i++) {
    const z = text[i]
    if (z === '{' || z === '[') {
      offen.push(z === '{' ? '}' : ']')
      schluessel = z === '{'
      fertigBis(i + 1)
    } else if (z === '}' || z === ']') {
      offen.pop()
      fertigBis(i + 1)
      if (offen.length === 0) break
    } else if (z === ',') schluessel = offen.at(-1) === '}'
    else if (z === ':') schluessel = false
    else if (z === '"') {
      let ende = i + 1
      while (text[ende] !== '"') {
        if (ende >= text.length) break lauf
        ende += text[ende] === '\\' ? 2 : 1
      }
      i = ende
      if (!schluessel) fertigBis(i + 1)
    } else if (/\S/.test(z)) {
      // Zahl, true, false oder null: erst vollständig, wenn danach noch etwas kommt.
      const rest = /[\s,\]}]/.exec(text.slice(i))
      if (!rest) break
      i += rest.index - 1
      fertigBis(i + 1)
    }
  }
  try {
    return JSON.parse(text.slice(start, schnitt) + klammern) as Record<string, unknown>
  } catch {
    return {}
  }
}
