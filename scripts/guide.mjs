// Guide utilisateur : docs/guide.md (seule source à éditer) → public/guide.html (page autonome, sans dépendance).
// Usage : npm run guide (lancé aussi par npm run build). Markdown accepté : # / ## / ###, paragraphes,
// listes « - » imbriquées par 2 espaces, tableaux « | », **gras**, `touche` (→ <kbd>), --- (ignoré).
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
export const slug = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/^\d+\.\s*/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

/** Mise en forme d'une ligne : échappement, gras, touches, pastilles Joueur / MJ. */
export function inline(s) {
  return esc(s)
    .replace(/`([^`]+)`/g, '<kbd>$1</kbd>')
    .replace(/🎲 ?(?:\*\*)?Joueur(?:\*\*)?/g, '<span class="tag j">🎲 Joueur</span>')
    .replace(/👑 ?(?:\*\*)?MJ(?:\*\*)?/g, '<span class="tag m">👑 MJ</span>')
    .replace(/\(👑\)/g, '<span class="tag m">👑 MJ</span>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
}

/** Liste imbriquée (indentation par 2 espaces) → HTML. */
function list(items) {
  let html = '', depth = -1
  for (const { level, text } of items) {
    if (level > depth) html += '<ul><li>'.repeat(level - depth)
    else html += '</li>' + '</ul></li>'.repeat(depth - level) + '<li>'
    html += inline(text)
    depth = level
  }
  return html + '</li></ul>'.repeat(depth + 1)
}

function table(rows) {
  const cells = r => r.trim().replace(/^\||\|$/g, '').split('|').map(c => inline(c.trim()))
  const [head, , ...body] = rows
  return `<div class="tw"><table><thead><tr>${cells(head).map(c => `<th>${c}</th>`).join('')}</tr></thead><tbody>${body.map(r => `<tr>${cells(r).map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
}

/** Markdown du guide → { title, sections: [{id, title, html}], intro }. */
export function parse(md) {
  const lines = md.split('\n')
  let title = '', intro = '', cur = null, para = [], items = [], rows = []
  const sections = []
  const out = h => { if (cur) cur.html += h; else intro += h }
  const flush = () => {
    if (para.length) out(`<p>${inline(para.join(' '))}</p>`)
    if (items.length) out(list(items))
    if (rows.length) out(table(rows))
    para = []; items = []; rows = []
  }
  for (const raw of lines) {
    const line = raw.trimEnd(), t = line.trim()
    if (!t || t === '---') { flush(); continue }
    if (t.startsWith('|')) { if (!rows.length) flush(); rows.push(t); continue }
    if (rows.length) flush()
    const h = /^(#{1,3}) (.*)$/.exec(line)
    if (h) {
      flush()
      if (h[1] === '#') title = h[2]
      else if (h[1] === '##') sections.push(cur = { id: slug(h[2]), title: h[2], html: '' })
      else out(`<h3>${inline(h[2])}</h3>`)
      continue
    }
    const li = /^( *)- (.*)$/.exec(line)
    if (li) { if (para.length) flush(); items.push({ level: Math.floor(li[1].length / 2), text: li[2] }); continue }
    if (items.length && /^ +/.test(line)) { items.at(-1).text += ' ' + t; continue } // suite d'un élément de liste
    if (items.length) flush()
    para.push(t)
  }
  flush()
  return { title, intro, sections }
}

export const sourceHash = md => createHash('sha256').update(md).digest('hex').slice(0, 16)

const CSS = `
:root{--accent:#7cc7ff;--hp:#ef5777;--gold:#e9c46a;--ink:#07090e;--panel:#0b0f17;--line:#232b3a;--dim:#7b8798;--text:#d6dde8;color-scheme:dark}
*{box-sizing:border-box}
html{scroll-behavior:smooth;scroll-padding-top:16px}
body{margin:0;background:var(--ink);color:var(--text);font:16px/1.55 Rajdhani,'Segoe UI',system-ui,sans-serif}
a{color:var(--accent)}
nav{position:fixed;top:0;left:0;bottom:0;width:270px;overflow-y:auto;padding:16px 12px;background:var(--panel);border-right:1px solid var(--line)}
nav .brand{display:block;font-weight:700;letter-spacing:.35em;color:var(--accent);text-decoration:none;font-size:20px}
nav .sub{font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:var(--dim);margin:2px 0 12px}
nav ol{list-style:none;margin:10px 0 0;padding:0}
nav li a{display:block;padding:5px 8px;border-left:2px solid transparent;color:var(--text);text-decoration:none;font-weight:600}
nav li a:hover{color:var(--accent)}
nav li a.on{border-left-color:var(--accent);color:var(--accent);background:color-mix(in srgb,var(--accent) 10%,transparent)}
nav li a.none{opacity:.35}
input{width:100%;padding:6px 8px;background:rgb(0 0 0/.35);border:1px solid var(--line);color:#e8edf4;font:14px ui-monospace,'Share Tech Mono',monospace}
input:focus-visible,a:focus-visible{outline:1px solid var(--accent);outline-offset:1px}
#count{font-size:12px;color:var(--dim);min-height:18px;margin-top:4px}
main{margin-left:270px;padding:24px clamp(16px,4vw,48px) 80px;max-width:1000px}
h1{font-size:30px;letter-spacing:.12em;color:var(--accent);margin:0 0 8px}
section{position:relative;margin:28px 0;padding:4px 20px 12px;background:color-mix(in srgb,var(--panel) 90%,transparent);border:1px solid color-mix(in srgb,var(--accent) 22%,var(--line))}
section::before,section::after{content:'';position:absolute;width:10px;height:10px;border:0 solid var(--accent)}
section::before{top:-1px;left:-1px;border-top-width:2px;border-left-width:2px}
section::after{bottom:-1px;right:-1px;border-bottom-width:2px;border-right-width:2px}
h2{font-size:15px;letter-spacing:.18em;text-transform:uppercase;color:var(--accent);margin:0 -20px 12px;padding:10px 20px;border-bottom:1px solid color-mix(in srgb,var(--accent) 14%,var(--line))}
h3{font-size:17px;color:var(--gold);margin:20px 0 6px}
strong{color:#fff;font-weight:700}
ul{padding-left:20px;margin:6px 0}
li{margin:3px 0}
li::marker{color:var(--accent)}
kbd{display:inline-block;min-width:1.6em;padding:0 6px;border:1px solid var(--line);border-bottom-width:2px;background:#121826;color:#e8edf4;font:13px ui-monospace,'Share Tech Mono',monospace;text-align:center;line-height:1.5}
.tag{display:inline-block;padding:0 7px;border:1px solid;font-size:13px;font-weight:700;white-space:nowrap;line-height:1.5}
.tag.j{color:#7fff6b;border-color:#7fff6b66;background:#7fff6b14}
.tag.m{color:#f0abfc;border-color:#f0abfc66;background:#f0abfc14}
.tw{overflow-x:auto;margin:8px 0}
table{border-collapse:collapse;width:100%;font-size:15px}
th{text-align:left;font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:var(--dim);border-bottom:1px solid var(--accent);padding:6px 8px}
td{border-bottom:1px solid var(--line);padding:6px 8px;vertical-align:top}
mark{background:var(--gold);color:var(--ink);padding:0 1px}
.hid{display:none!important}
#empty{color:var(--dim)}
@media (max-width:800px){
 nav{position:sticky;width:auto;bottom:auto;z-index:2;padding:10px 12px;border-right:0;border-bottom:1px solid var(--line)}
 nav .sub{display:none}
 nav ol{display:flex;gap:4px;overflow-x:auto;white-space:nowrap;margin-top:8px;scrollbar-width:none}
 nav li a{border-left:0;border-bottom:2px solid transparent;padding:4px 8px}
 nav li a.on{border-bottom-color:var(--accent)}
 main{margin-left:0;padding:12px 12px 60px}
 html{scroll-padding-top:120px}
 section{padding:4px 12px 10px}
 h2{margin:0 -12px 10px;padding:10px 12px}
 h1{font-size:24px}
}`

// Sommaire actif (section la plus haute visible) et recherche (filtre + surlignage, sans tenir compte des accents ni de la casse).
const JS = `
const links=[...document.querySelectorAll('nav li a')],secs=[...document.querySelectorAll('main section')]
const spy=()=>{let cur=secs.find(s=>!s.classList.contains('hid'))||secs[0];for(const s of secs)if(!s.classList.contains('hid')&&s.getBoundingClientRect().top<innerHeight*.3)cur=s
 for(const a of links){const on=a.hash==='#'+cur.id;a.classList.toggle('on',on);if(on&&innerWidth<=800)a.scrollIntoView({block:'nearest',inline:'nearest'})}}
addEventListener('scroll',spy,{passive:true});spy()
const fold=s=>s.normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').toLowerCase()
const main=document.querySelector('main'),box=document.getElementById('q'),count=document.getElementById('count'),empty=document.getElementById('empty')
const blocks=[...main.querySelectorAll('section :is(p,li,tbody tr,h3)')]
// texte propre d'un bloc : sans sa sous-liste (un élément de liste parent ne trouve que sa propre ligne)
const own=e=>{const w=document.createTreeWalker(e,NodeFilter.SHOW_TEXT,{acceptNode:n=>e.tagName!=='LI'||n.parentElement.closest('li')===e?1:3}),r=[];while(w.nextNode())r.push(w.currentNode);return r}
function mark(nodes,q){for(const n of nodes){const f=fold(n.data);let i=f.indexOf(q);if(i<0)continue;const frag=document.createDocumentFragment();let last=0
 while(i>=0){frag.append(n.data.slice(last,i));const m=document.createElement('mark');m.textContent=n.data.slice(i,i+q.length);frag.append(m);last=i+q.length;i=f.indexOf(q,last)}
 frag.append(n.data.slice(last));n.replaceWith(frag)}}
box.addEventListener('input',()=>{const q=fold(box.value.trim())
 main.querySelectorAll('mark').forEach(m=>m.replaceWith(m.textContent));main.normalize()
 main.querySelectorAll('.hid').forEach(e=>e.classList.remove('hid'))
 if(q.length<2){count.textContent='';empty.classList.add('hid');links.forEach(a=>a.classList.remove('none'));spy();return}
 const hits=blocks.filter(e=>{const t=own(e);if(!fold(t.map(n=>n.data).join('')).includes(q))return false;mark(t,q);return true})
 for(const e of blocks)if(!hits.includes(e)&&!hits.some(h=>e.contains(h)))e.classList.add('hid')
 main.querySelectorAll('section :is(ul,.tw)').forEach(e=>{if(!e.querySelector('li:not(.hid),tbody tr:not(.hid)'))e.classList.add('hid')})
 for(const s of secs)s.classList.toggle('hid',!hits.some(h=>s.contains(h)))
 // sous-titre gardé au-dessus de ses résultats, pour le contexte
 for(const s of secs){let h=null;for(const c of s.children){if(c.tagName==='H3'){h=c;continue}if(h&&!c.classList.contains('hid')&&hits.some(x=>c.contains(x)))h.classList.remove('hid')}}
 links.forEach(a=>a.classList.toggle('none',document.querySelector(a.hash).classList.contains('hid')))
 count.textContent=hits.length?hits.length+' résultat'+(hits.length>1?'s':''):'';empty.classList.toggle('hid',hits.length>0);spy()})
`

export function render(md) {
  const { title, intro, sections } = parse(md)
  const toc = sections.map(s => `<li><a href="#${s.id}">${inline(s.title)}</a></li>`).join('')
  const body = sections.map(s => `<section id="${s.id}"><h2>${inline(s.title)}</h2>${s.html}</section>`).join('\n')
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="source-hash" content="${sourceHash(md)}">
<!-- Généré par scripts/guide.mjs depuis docs/guide.md : ne pas éditer à la main (npm run guide). -->
<title>${esc(title)}</title>
<link rel="icon" type="image/svg+xml" href="favicon.svg">
<style>${CSS.trim()}</style>
</head>
<body>
<nav aria-label="Sommaire">
<a class="brand" href="./">SYSTÈME</a>
<div class="sub">Guide du jeu</div>
<input id="q" type="search" placeholder="Rechercher (bouton, touche…)" aria-label="Rechercher dans le guide" autocomplete="off">
<div id="count" role="status" aria-live="polite"></div>
<ol>${toc}</ol>
</nav>
<main>
<h1>${inline(title)}</h1>
${intro}
<p id="empty" class="hid">Aucun résultat.</p>
${body}
</main>
<script>${JS.trim()}</script>
</body>
</html>
`
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const root = join(import.meta.dirname, '..')
  const html = render(readFileSync(join(root, 'docs/guide.md'), 'utf8'))
  writeFileSync(join(root, 'public/guide.html'), html)
  console.log(`public/guide.html : ${(Buffer.byteLength(html) / 1024).toFixed(1)} Ko`)
}
