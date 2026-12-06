/// <reference types="node" />
// Guide utilisateur : public/guide.html est généré depuis docs/guide.md par scripts/guide.mjs (npm run guide).
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'

const root = join(import.meta.dirname, '../..')
const md = readFileSync(join(root, 'docs/guide.md'), 'utf8')
const html = readFileSync(join(root, 'public/guide.html'), 'utf8')

test('guide.html à jour avec docs/guide.md (sinon : npm run guide)', () => {
  expect(html).toContain(`<meta name="source-hash" content="${createHash('sha256').update(md).digest('hex').slice(0, 16)}">`)
})

test('guide.html léger et autonome', () => {
  expect(Buffer.byteLength(html)).toBeLessThan(60 * 1024)
  expect(html).not.toMatch(/(src|href)="(https?:)?\/\//) // aucune requête externe
  expect(html).not.toContain('**') // tout le gras a été converti
})
