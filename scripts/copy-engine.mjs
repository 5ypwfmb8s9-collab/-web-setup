// Kopiert Stockfish aus dem npm-Paket nach public/engine/ (nicht im Repo, wird bei jedem Build erzeugt).
// - stockfish.*: Variante lite-single, 1,8 MB, läuft immer.
// - stockfish-gross.js und stockfish-voll.wasm: Variante single mit dem großen Netz, rund 95 MB.
//   Die Namen sind mit Absicht verschieden, siehe src/engine/netz.ts. Die App lädt das Netz nur auf Wunsch.
import { copyFileSync, existsSync, mkdirSync, rmSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const bin = join(root, 'node_modules', 'stockfish', 'bin')
const ziel = join(root, 'public', 'engine')

mkdirSync(ziel, { recursive: true })
rmSync(join(ziel, 'stockfish-voll.js'), { force: true })
copyFileSync(join(bin, 'stockfish-19-lite-single.js'), join(ziel, 'stockfish.js'))
copyFileSync(join(bin, 'stockfish-19-lite-single.wasm'), join(ziel, 'stockfish.wasm'))
copyFileSync(join(bin, 'stockfish-19-single.js'), join(ziel, 'stockfish-gross.js'))
// Stockfish steht unter der GPLv3. Der Lizenztext gehört zu den Dateien dazu.
copyFileSync(join(bin, '..', 'Copying.txt'), join(ziel, 'Copying.txt'))
const voll = join(bin, 'stockfish-19-single.wasm')
const vollZiel = join(ziel, 'stockfish-voll.wasm')
if (!existsSync(vollZiel) || statSync(vollZiel).size !== statSync(voll).size) copyFileSync(voll, vollZiel)
console.log('Stockfish (lite-single und single) nach public/engine kopiert')
