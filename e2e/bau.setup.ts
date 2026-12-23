// Baut die App einmal so, wie sie auf GitHub Pages liegt. Darauf laufen die Tests in fertig.spec.ts.
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { test } from '@playwright/test'
import { BASIS, BAU } from './pages'

test('Fertigen Build erzeugen', () => {
  const optionen = { cwd: fileURLToPath(new URL('..', import.meta.url)), stdio: 'pipe' as const }
  execFileSync('node', ['scripts/copy-engine.mjs'], optionen)
  execFileSync('npx', ['vite', 'build', '--base', BASIS, '--outDir', BAU, '--emptyOutDir'], optionen)
})
