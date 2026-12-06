// Construit public/sprites/<id>.webp : un sprite vu de dessus pour chaque entrée de TILES (sols 64×64 opaques, objets
// (w + 2·SPRITE_PAD) × (d + 2·SPRITE_PAD) cases à rot 0, fond transparent), pour la vue 2D des cartes en tuiles (Map2D).
// Usage : node scripts/sprites.mjs   (ou npm run sprites) — voir docs/donnees.md « Sprites 2D ».
// Lance un vite temporaire sur le port 5181 (page scripts/sprites.html) et Chrome headless du système (profil jetable dans
// le dossier temporaire, rendu logiciel swiftshader), reçoit chaque image par POST et l'écrit. Déterministe : relancer
// donne les mêmes fichiers. Chrome : variable CHROME, sinon /usr/bin/google-chrome.
import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'vite'

const ROOT = new URL('..', import.meta.url).pathname
const OUT = join(ROOT, 'public/sprites')
const PORT = 5181
const CHROME = process.env.CHROME || '/usr/bin/google-chrome'
const TIMEOUT = 10 * 60 * 1000

rmSync(OUT, { recursive: true, force: true })
mkdirSync(OUT, { recursive: true })

const body = req => new Promise((ok, ko) => {
  let s = ''
  req.on('data', d => { s += d }).on('end', () => ok(JSON.parse(s))).on('error', ko)
})
let finish
const finished = new Promise(ok => { finish = ok })
const errors = []
let count = 0
const server = await createServer({
  configFile: false, root: ROOT, logLevel: 'warn',
  cacheDir: 'node_modules/.vite-sprites', // pas le cache du serveur de dev
  server: { port: PORT, strictPort: true },
  plugins: [{
    name: 'sprites',
    configureServer: s => {
      s.middlewares.use('/__sprite', async (req, res) => {
        const { id, data, over, error } = await body(req)
        if (error) { errors.push(`${id} : ${error}`); console.error(`ÉCHEC ${id} : ${error}`) }
        else {
          const buf = Buffer.from(data.slice(data.indexOf(',') + 1), 'base64')
          writeFileSync(join(OUT, `${id}.webp`), buf)
          count++
          console.log(`${id.padEnd(24)} ${String(buf.length).padStart(6)} o  débord ${over}`)
        }
        res.end('ok')
      })
      s.middlewares.use('/__done', (_req, res) => { res.end('ok'); finish() })
    },
  }],
})
await server.listen()

const profile = mkdtempSync(join(tmpdir(), 'arise-sprites-'))
const chrome = spawn(CHROME, [
  '--headless=new', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--disable-extensions',
  '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--force-device-scale-factor=1',
  '--remote-debugging-port=0', // sinon Chrome headless se ferme dès la page chargée
  `http://localhost:${PORT}/scripts/sprites.html`,
], { stdio: 'ignore', env: { ...process.env, TMPDIR: '/tmp' } }) // socket de Chrome : chemin court (limite de 108 caractères)
chrome.on('exit', code => { errors.push(`Chrome s'est arrêté (code ${code})`); finish() })
const timer = setTimeout(() => { errors.push('délai dépassé'); finish() }, TIMEOUT)
await finished
clearTimeout(timer)
chrome.removeAllListeners('exit')
chrome.kill()
await server.close()
await new Promise(ok => setTimeout(ok, 500)) // Chrome libère son profil avant qu'on l'efface
rmSync(profile, { recursive: true, force: true })

const total = readdirSync(OUT).reduce((a, f) => a + statSync(join(OUT, f)).size, 0)
console.log(`${count} sprites, ${(total / 1024).toFixed(0)} Kio dans public/sprites/`)
if (errors.length) { console.error(`${errors.length} échec(s)`); process.exit(1) }
