// Kopiert die Stockfish-Engine (Variante lite-single) aus dem npm-Paket nach public/engine/.
// Der Worker sucht sein WebAssembly unter dem Namen stockfish.wasm im selben Ordner.
import { copyFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const bin = join(root, 'node_modules', 'stockfish', 'bin')
const ziel = join(root, 'public', 'engine')

mkdirSync(ziel, { recursive: true })
copyFileSync(join(bin, 'stockfish-19-lite-single.js'), join(ziel, 'stockfish.js'))
copyFileSync(join(bin, 'stockfish-19-lite-single.wasm'), join(ziel, 'stockfish.wasm'))
console.log('Stockfish lite-single nach public/engine kopiert')
