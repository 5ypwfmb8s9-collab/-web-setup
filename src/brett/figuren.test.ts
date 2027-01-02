import { execFileSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { figurBild, freistehend } from './figuren'

const ORDNER = 'public/pieces'

test('Für jede Figur beider Farben liegt ein Bild bereit, und sonst nichts', () => {
  const noetig = (['w', 'b'] as const).flatMap((f) => (['k', 'q', 'r', 'b', 'n', 'p'] as const).map((a) => figurBild(f, a).split('/').pop()))
  expect(readdirSync(ORDNER).sort()).toEqual(noetig.sort())
})

test('Die Bilder sind genau die, die scripts/figuren.mjs zeichnet', () => {
  const neu = mkdtempSync(join(tmpdir(), 'figuren-'))
  try {
    execFileSync(process.execPath, ['scripts/figuren.mjs', neu])
    for (const datei of readdirSync(ORDNER)) expect(readFileSync(join(neu, datei), 'utf8') === readFileSync(join(ORDNER, datei), 'utf8'), datei).toBe(true)
  } finally {
    rmSync(neu, { recursive: true })
  }
})

test('Nur schwarze Figuren brauchen ohne Feld dahinter eine helle Kante', () => {
  expect([freistehend('b'), freistehend('w')]).toEqual(['figur-frei', ''])
})
