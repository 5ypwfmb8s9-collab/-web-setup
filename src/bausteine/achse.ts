/** Runde Stufen für eine senkrechte Achse, höchstens fünf Linien. */
export function achse(min: number, max: number): { unten: number; oben: number; stufen: number[] } {
  const breite = Math.max(1, max - min)
  const schritt = [10, 20, 50, 100, 200, 500, 1000].find((s) => breite / s <= 3) ?? 1000
  let unten = Math.floor(min / schritt) * schritt
  let oben = Math.ceil(max / schritt) * schritt
  if (unten === oben) {
    unten -= schritt
    oben += schritt
  }
  const stufen = []
  for (let s = unten; s <= oben; s += schritt) stufen.push(s)
  return { unten, oben, stufen }
}
