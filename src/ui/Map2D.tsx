import { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { activeMap, activeTokenId } from '../game/reducer'
import { TILE } from '../game/tiles'
import { reachable } from '../game/path'
import { PROPS, VISION, type PropKind, type Token } from '../game/types'
import { lightSources, lockedCells, seenTokens } from '../game/vision'
import { dispatch } from '../net/session'
import { TURN_COLOR, SHADE_K, brushAction, brushCells, isBrush, objectFits, shadeCanvas, shownProps, tokenLook, useRangeCells, visibleCells, type MapProps, type Stroke } from './map'
import { PATH_BAD, PATH_COLOR, budgetOf, moverOf, planPath, prune, stepWalker, track, type Walker } from './walk'
import { BIG_MAP, FOLLOW_CELLS, blockRes, blocksToDraw, mapBlocks, spritePlace, spriteUrl, toEvict, toPlace, type Block } from './tiles2d'

const CELL = 48
type Drag = { kind: 'pan'; moved: boolean } | { kind: 'token'; id: string; x: number; y: number } | ({ kind: 'paint' } & Stroke)

// Décor vu du dessus, dessiné dans une case unité (0..1). Couleurs : voir design.md « Décor de carte ».
const poly = (c: CanvasRenderingContext2D, pts: number[]) => {
  c.beginPath(); c.moveTo(pts[0], pts[1])
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1])
  c.closePath(); c.fill(); c.stroke()
}
const disc = (c: CanvasRenderingContext2D, x: number, y: number, r: number) => { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); c.stroke() }
// --- Cartes en tuiles : sprites précalculés (public/sprites) posés au canvas, fond en blocs de BLOCK cases (docs/carte.md) ---
// Sprites chargés à la demande (seuls les ids des blocs affichés), en cache pour toute la page ; null = en échec (repli gris).
const sprites = new Map<string, HTMLImageElement | null>()
const loading = new Set<string>()
function loadSprite(id: string, done: () => void) {
  if (sprites.has(id) || loading.has(id)) return
  loading.add(id)
  const i = new Image()
  i.onload = () => { sprites.set(id, i); loading.delete(id); done() }
  i.onerror = () => { sprites.set(id, null); loading.delete(id); done() }
  i.src = spriteUrl(id)
}
/** Canvas d'un bloc à `res` px par case : sols, puis objets (hauteur croissante) tournés sur leur empreinte avec ombre portée. */
function buildBlock(b: Block, tiles: string[], cols: number, res: number) {
  const cv = document.createElement('canvas')
  cv.width = b.w * res; cv.height = b.h * res
  const c = cv.getContext('2d')!
  c.imageSmoothingQuality = 'high'
  c.translate(-b.x0 * res, -b.y0 * res)
  c.fillStyle = '#6b7280'
  for (let y = b.y0; y < b.y0 + b.h; y++) for (let x = b.x0; x < b.x0 + b.w; x++) {
    const id = tiles[y * cols + x], img = sprites.get(id)
    if (img) c.drawImage(img, x * res, y * res, res, res)
    else if (TILE[id]) c.fillRect(x * res, y * res, res, res)
  }
  for (const o of b.objects) {
    const p = spritePlace(o), def = TILE[o.id], img = sprites.get(o.id)
    c.save()
    // ombre douce vers le sud-est, proportionnelle à la hauteur (décalage hors transformation : toujours sud-est)
    if (def.height > 0.2) {
      c.shadowColor = 'rgba(10,7,4,.42)'; c.shadowBlur = 0.2 * res
      c.shadowOffsetX = c.shadowOffsetY = Math.min(0.45, 0.08 * def.height) * res
    }
    c.translate(p.cx * res, p.cy * res); c.rotate(p.angle)
    if (img) c.drawImage(img, (-p.w / 2) * res, (-p.h / 2) * res, p.w * res, p.h * res)
    else c.fillRect((-def.w / 2) * res, (-def.d / 2) * res, def.w * res, def.d * res)
    c.restore()
  }
  return cv
}
const BLOCK_BYTES = 96 << 20 // mémoire des canvas de blocs (un bloc 16 × 16 à 64 px = 4 Mio) : au-delà, les plus anciens non affichés partent
const BUILDS_PER_FRAME = 4 // blocs construits par image au plus (le reste à l'image suivante : pas d'à-coup au zoom)

const PROP_ICON: Record<PropKind, (c: CanvasRenderingContext2D) => void> = {
  arbre: c => {
    c.fillStyle = '#2f6b3a'; c.strokeStyle = '#1d3f24'; disc(c, 0.5, 0.5, 0.4)
    c.fillStyle = '#3d8a4a'; c.strokeStyle = 'transparent'; disc(c, 0.42, 0.42, 0.2)
  },
  rocher: c => { c.fillStyle = '#7a7f87'; c.strokeStyle = '#3e434b'; poly(c, [0.2, 0.55, 0.3, 0.28, 0.55, 0.2, 0.78, 0.35, 0.8, 0.62, 0.6, 0.8, 0.3, 0.76]) },
  muret: c => {
    c.fillStyle = '#8a8478'; c.strokeStyle = '#4a463f'
    for (const [x, y, w, h] of [[0.08, 0.38, 0.26, 0.24], [0.37, 0.35, 0.26, 0.3], [0.66, 0.4, 0.26, 0.22]]) { c.fillRect(x, y, w, h); c.strokeRect(x, y, w, h) }
  },
  caisses: c => {
    c.fillStyle = '#8b5a2b'; c.strokeStyle = '#4a2f16'
    for (const [x, y, w] of [[0.12, 0.42, 0.4], [0.5, 0.18, 0.36]]) {
      c.fillRect(x, y, w, w); c.strokeRect(x, y, w, w)
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + w, y + w); c.moveTo(x + w, y); c.lineTo(x, y + w); c.stroke()
    }
  },
  mur: c => {
    c.fillStyle = '#5c6270'; c.strokeStyle = '#3b404a'; c.fillRect(0, 0, 1, 1)
    c.beginPath()
    for (const y of [0.33, 0.66]) { c.moveTo(0, y); c.lineTo(1, y) }
    for (const [x, y] of [[0.5, 0], [0.25, 0.33], [0.75, 0.33], [0.5, 0.66]]) { c.moveTo(x, y); c.lineTo(x, y + 0.33) }
    c.stroke()
  },
  colonne: c => {
    c.fillStyle = '#b9b4a8'; c.strokeStyle = '#6f6a60'; disc(c, 0.5, 0.5, 0.34)
    c.fillStyle = 'transparent'; disc(c, 0.5, 0.5, 0.22)
  },
  eau: c => { c.fillStyle = 'rgba(63,155,214,.45)'; c.fillRect(0, 0, 1, 1) }, // aplat pleine case : les cases voisines se fondent
  tronc: c => {
    c.fillStyle = '#5a3d26'; c.strokeStyle = '#2e1f13'; poly(c, [0.14, 0.72, 0.68, 0.18, 0.84, 0.34, 0.3, 0.88])
    c.fillStyle = '#a07850'; disc(c, 0.76, 0.26, 0.11)
  },
  buisson: c => {
    c.fillStyle = '#2f6b3a'; c.strokeStyle = '#1d3f24'; disc(c, 0.5, 0.52, 0.34)
    c.fillStyle = '#b8433a'; c.strokeStyle = '#6e2520'
    for (const [x, y, r] of [[0.38, 0.42, 0.15], [0.62, 0.46, 0.14], [0.48, 0.66, 0.13]]) disc(c, x, y, r)
  },
}

export function Map2D({ state, assets, me, selected, select, tool, onCell, moveMode = 'marche', rangePreview }: MapProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const view = useRef({ scale: 1, x: 0, y: 0 })
  const drag = useRef<Drag | null>(null)
  const [, redraw] = useReducer((n: number) => n + 1, 0)
  const [img, setImg] = useState<HTMLImageElement | null>(null)
  const hover = useRef<{ x: number; y: number } | null>(null) // case sous le pointeur (fantôme de pose)
  const cache = useRef(new Map<string, { sig: string; cv: HTMLCanvasElement }>()) // canvas des blocs, clé `bloc@res`, ordre = récence
  const walkers = useRef(new Map<string, Walker>()) // position affichée des pions (glissent case par case le long de Token.walk, walk.ts)
  const frame = useRef(0) // image demandée pendant une marche (une seule à la fois)
  const [aim, setAim] = useState<{ x: number; y: number } | null>(null) // case survolée : aperçu du clic-chemin

  const map = activeMap(state)
  const isMj = me.role === 'mj'
  const tokens = state.tokens.filter(t => t.mapId === map.id)
  const vis = useMemo(() => visibleCells(map, state.tokens), [map, state.tokens]) // une passe, comme en 3D
  const shown = tokens.filter(t => isMj || t.playerId || vis[t.y * map.cols + t.x])
  const tuiles = map.mode === 'tuiles'
  const src = map.imageId && !tuiles ? assets[map.imageId] : undefined // carte en tuiles : image ignorée
  const lock = lockedCells(map) // en cache par carte
  // joueur : sans les objets ancrés dans une zone verrouillée (leur débord trahirait la zone) ; un bloc inchangé garde sa sig : pas reconstruit
  const blocks = useMemo(() => (tuiles ? mapBlocks(map, isMj ? null : lock) : null), [tuiles, map, isMj, lock])
  // clic-chemin (moveAlong) : pion déplacé, PM s'il est limité (combat), chemin prévu vers la case survolée, cases atteignables
  const mover = moverOf(tokens, me, selected, tool)
  const budget = mover && budgetOf(state, mover, isMj)
  // pions vus (MJ : tous) : seuls contournés par l'aperçu et le chemin envoyé, comme l'hôte ; seuls sélectionnables d'un clic
  const seen = useMemo(() => seenTokens(map, state.tokens, me.id, isMj), [map, state.tokens, me.id, isMj])
  // (mémos sur l'état entier : tout le reste en est dérivé)
  const plan = useMemo(() => {
    const m = activeMap(state), t = moverOf(state.tokens.filter(t => t.mapId === m.id), me, selected, tool)
    return t && aim ? planPath(m, seen, t, aim, moveMode, me.role === 'mj', budgetOf(state, t, me.role === 'mj')) : undefined
  }, [state, seen, me, selected, tool, aim, moveMode])
  const reach = useMemo(() => {
    const m = activeMap(state), t = moverOf(state.tokens.filter(t => t.mapId === m.id), me, selected, tool), isMj = me.role === 'mj'
    const pm = t && budgetOf(state, t, isMj)
    return t && pm ? reachable(m, seen, t, pm, { tokenId: t.id, isMj, mode: moveMode }) : null
  }, [state, seen, me, selected, tool, moveMode])
  // aperçu de portée (survol d'une compétence) : recalculé seulement si le pion bouge ou la portée change
  const rt = rangePreview ? shown.find(t => t.id === rangePreview.tokenId) : undefined
  const rangeAt = useRangeCells(map.cols, map.rows, rt?.x, rt?.y, rt && rangePreview?.range)
  const ranged = rt && rangeAt && { cells: rangeAt, color: tokenLook(state, rt).color }
  // grande carte en tuiles, côté joueur : vue centrée sur le groupe, qui le suit (comme Follow en 3D) ; le MJ voit toute la carte
  const follow = tuiles && !isMj && Math.max(map.cols, map.rows) > BIG_MAP
  const party = tokens.filter(t => t.playerId)
  const px = party.length ? party.reduce((a, t) => a + t.x + 0.5, 0) / party.length : map.cols / 2
  const py = party.length ? party.reduce((a, t) => a + t.y + 0.5, 0) / party.length : map.rows / 2
  // shortcut: pas de fondu au déblocage d'une zone en 2D (cartes image et en tuiles, la 3D en a un), l'ajouter si le saut gêne en jeu
  const shade = useMemo(() => shadeCanvas(map, state.tokens, isMj), [map, state.tokens, isMj]) // obscurité + brouillard + zones verrouillées, comme en 3D

  useEffect(() => {
    setImg(null)
    if (!src) return
    const i = new Image()
    i.onload = () => setImg(i)
    i.src = src
  }, [src])

  // cadre la carte entière quand elle change (grande carte suivie : cadrage proche sur le groupe)
  useEffect(() => {
    const cv = canvas.current!
    const top = 56, h = cv.clientHeight - top - 180 // zone laissée libre par la barre du haut et le HUD
    if (follow) {
      const scale = Math.min(cv.clientWidth, h) / (FOLLOW_CELLS * CELL)
      view.current = { scale, x: cv.clientWidth / 2 - px * CELL * scale, y: top + h / 2 - py * CELL * scale }
    } else {
      const scale = Math.min(cv.clientWidth / (map.cols * CELL), h / (map.rows * CELL)) * 0.95
      view.current = { scale, x: (cv.clientWidth - map.cols * CELL * scale) / 2, y: top + (h - map.rows * CELL * scale) / 2 }
    }
    redraw()
  }, [map.id, map.cols, map.rows])

  // suit le groupe en douceur quand un pion bouge (le joueur zoome et déplace librement entre-temps)
  // shortcut: vise la position d'état (arrivée) et non le pion qui glisse le long du chemin, suivre le marcheur si l'écart se voit
  useEffect(() => {
    if (!follow) return
    const cv = canvas.current!
    let raf = 0, last = performance.now()
    const step = (now: number) => {
      const v = view.current, k = Math.min(1, ((now - last) / 1000) * 4)
      last = now
      const gx = cv.clientWidth / 2 - px * CELL * v.scale, gy = 56 + (cv.clientHeight - 236) / 2 - py * CELL * v.scale
      v.x += (gx - v.x) * k; v.y += (gy - v.y) * k
      redraw()
      if (Math.abs(gx - v.x) + Math.abs(gy - v.y) > 0.5) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [follow, px, py])

  useEffect(() => {
    const ro = new ResizeObserver(redraw)
    ro.observe(canvas.current!)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    const cv = canvas.current!
    const dpr = window.devicePixelRatio || 1
    const w = cv.clientWidth, h = cv.clientHeight
    if (cv.width !== w * dpr || cv.height !== h * dpr) { cv.width = w * dpr; cv.height = h * dpr }
    const v = view.current
    const W = map.cols * CELL, H = map.rows * CELL
    const place = (c: CanvasRenderingContext2D) => c.setTransform(dpr * v.scale, 0, 0, dpr * v.scale, dpr * v.x, dpr * v.y)
    const ctx = cv.getContext('2d')!
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.fillStyle = '#05070b'
    ctx.fillRect(0, 0, cv.width, cv.height)
    place(ctx)

    if (img) ctx.drawImage(img, 0, 0, W, H)
    else { ctx.fillStyle = '#121824'; ctx.fillRect(0, 0, W, H) }
    if (blocks) {
      // fond en tuiles : blocs qui touchent la vue, à la résolution du zoom, bords arrondis au pixel physique (pas de couture)
      const s = CELL * v.scale, res = blockRes(s * dpr), lru = cache.current
      let built = 0, more = false
      const used = new Set<string>() // clés dessinées à cette image : jamais évincées
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      for (const b of blocksToDraw(blocks, map.cols, lock, isMj, { x0: -v.x / s, y0: -v.y / s, x1: (w - v.x) / s, y1: (h - v.y) / s })) {
        let ready = true
        for (const id of b.ids) if (!sprites.has(id)) { ready = false; loadSprite(id, redraw) }
        const key = `${b.key}@${res}`
        let e = lru.get(key)
        if (e?.sig !== b.sig && ready) {
          if (built < BUILDS_PER_FRAME) { e = { sig: b.sig, cv: buildBlock(b, map.tiles ?? [], map.cols, res) }; built++ }
          else more = true
        }
        if (e) { lru.delete(key); lru.set(key, e) } // récent
        // en attendant : même contenu à une autre résolution, sinon l'ancien contenu
        const alt = e?.sig === b.sig ? undefined : [64, 32, 16].map(r => `${b.key}@${r}`).find(k => lru.get(k)?.sig === b.sig)
        const show = alt ? lru.get(alt)! : e
        if (!show) continue
        used.add(alt ?? key)
        const X0 = Math.round(dpr * (v.x + b.x0 * s)), X1 = Math.round(dpr * (v.x + (b.x0 + b.w) * s))
        const Y0 = Math.round(dpr * (v.y + b.y0 * s)), Y1 = Math.round(dpr * (v.y + (b.y0 + b.h) * s))
        ctx.drawImage(show.cv, X0, Y0, X1 - X0, Y1 - Y0)
      }
      for (const k of toEvict([...lru].map(([k, e]) => [k, e.cv.width * e.cv.height * 4]), used, BLOCK_BYTES)) lru.delete(k)
      if (more) requestAnimationFrame(redraw)
      place(ctx)
    }
    // scène : grille à peine visible ; tuiles : trait sombre fin, lisible sur les sols texturés
    ctx.strokeStyle = map.mode === 'scene' ? 'rgba(255,255,255,.03)' : tuiles ? 'rgba(16,12,8,.25)' : 'rgba(255,255,255,.09)'
    ctx.lineWidth = 1 / v.scale
    ctx.beginPath()
    for (let x = 0; x <= map.cols; x++) { ctx.moveTo(x * CELL, 0); ctx.lineTo(x * CELL, H) }
    for (let y = 0; y <= map.rows; y++) { ctx.moveTo(0, y * CELL); ctx.lineTo(W, y * CELL) }
    ctx.stroke()

    for (const p of shownProps(map, vis, isMj)) {
      ctx.save()
      // size : icône à l'échelle du bloc, centrée sur la case d'ancrage ; traits à épaisseur constante
      const k = p.size ?? 1
      ctx.translate((p.x + 0.5 - k / 2) * CELL, (p.y + 0.5 - k / 2) * CELL); ctx.scale(CELL * k, CELL * k)
      ctx.lineWidth = 0.04 / k
      PROP_ICON[p.kind](ctx)
      // liseré de couvert : partiel = pointillé, total = plein, aucun (eau) = pas de liseré
      if (PROPS[p.kind].cover !== 'aucun') {
        ctx.strokeStyle = 'rgba(233,196,106,.75)'; ctx.lineWidth = 0.035 / k
        ctx.setLineDash(PROPS[p.kind].cover === 'total' ? [] : [0.12 / k, 0.08 / k])
        ctx.strokeRect(0.06, 0.06, 0.88, 0.88)
      }
      ctx.restore()
    }

    // nuit, tuiles : halo chaud additif autour des lumières posées visibles (ambiance seulement, le masque décide de ce qu'on voit)
    if (tuiles && map.vision !== 'jour') {
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      for (const l of lightSources(map, state.tokens)) {
        if (l.radius === VISION[map.vision].radius) continue // vision propre d'un joueur : pas de halo
        const cx = Math.min(map.cols - 1, Math.max(0, Math.round(l.x))), cy = Math.min(map.rows - 1, Math.max(0, Math.round(l.y)))
        if (!isMj && !vis[cy * map.cols + cx]) continue
        const X = (l.x + 0.5) * CELL, Y = (l.y + 0.5) * CELL, R = l.radius * 0.8 * CELL
        const g = ctx.createRadialGradient(X, Y, 0, X, Y, R)
        g.addColorStop(0, 'rgba(255,154,74,.3)'); g.addColorStop(0.4, 'rgba(255,154,74,.12)'); g.addColorStop(1, 'rgba(255,154,74,0)')
        ctx.fillStyle = g; ctx.fillRect(X - R, Y - R, 2 * R, 2 * R)
      }
      ctx.restore()
    }

    ctx.font = `${CELL * 0.5}px sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    for (const l of map.lights) if (isMj || vis[l.y * map.cols + l.x]) ctx.fillText('🔥', (l.x + 0.5) * CELL, (l.y + 0.5) * CELL)

    const active = activeTokenId(state)
    const d = drag.current
    // marche : position affichée = marcheur (synchronisé par Token.walk) ; redessine à chaque image tant qu'un pion marche
    const now = performance.now() / 1000
    let walking = false
    for (const t of tokens) { track(walkers.current, t, now); walking = stepWalker(walkers.current.get(t.id)!, now) || walking }
    prune(walkers.current, tokens)
    if (walking) frame.current ||= requestAnimationFrame(() => { frame.current = 0; redraw() })
    const drawToken = (t: Token, overlay: boolean) => {
      const at = d?.kind === 'token' && d.id === t.id ? d : walkers.current.get(t.id) ?? t
      const cx = (at.x + 0.5) * CELL, cy = (at.y + 0.5) * CELL, r = CELL * 0.38
      const look = tokenLook(state, t)
      if (overlay) {
        // anneaux dessinés par-dessus l'obscurité : tour actif et sélection
        if (t.id === active) {
          ctx.save()
          ctx.shadowColor = TURN_COLOR; ctx.shadowBlur = 18 * v.scale * dpr
          ctx.strokeStyle = TURN_COLOR; ctx.lineWidth = 3
          ctx.beginPath(); ctx.arc(cx, cy, r + 5, 0, Math.PI * 2); ctx.stroke()
          ctx.restore()
        }
        if (t.id === selected) {
          ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.setLineDash([5, 4])
          ctx.beginPath(); ctx.arc(cx, cy, r + 9, 0, Math.PI * 2); ctx.stroke()
          ctx.setLineDash([])
        }
        return
      }
      ctx.globalAlpha = look.dead ? 0.4 : 1
      ctx.fillStyle = '#0b0f17'
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill()
      ctx.strokeStyle = look.color; ctx.lineWidth = 3; ctx.stroke()
      ctx.fillStyle = look.color
      ctx.font = `700 ${CELL * 0.36}px Rajdhani, sans-serif`
      ctx.fillText(look.name.slice(0, 2).toUpperCase(), cx, cy + 1)
      ctx.fillStyle = 'rgba(0,0,0,.7)'; ctx.fillRect(cx - r, cy - r - 9, r * 2, 4)
      ctx.fillStyle = look.bar
      ctx.fillRect(cx - r, cy - r - 9, r * 2 * look.ratio, 4)
      ctx.font = `600 ${CELL * 0.24}px Rajdhani, sans-serif`
      ctx.fillStyle = '#e8edf4'
      ctx.strokeStyle = 'rgba(0,0,0,.8)'; ctx.lineWidth = 3
      ctx.strokeText(look.name, cx, cy + r + 9); ctx.fillText(look.name, cx, cy + r + 9)
      ctx.globalAlpha = 1
    }
    for (const t of shown) if (!t.playerId) drawToken(t, false)

    if (shade) {
      ctx.imageSmoothingEnabled = true // masque étiré et lissé : bord doux
      // déborde d'un demi-échantillon (centres de la marge) : le bord anticrénelé de l'image ne fuit pas
      const m = CELL / SHADE_K / 2
      ctx.drawImage(shade, 0.5, 0.5, shade.width - 1, shade.height - 1, -m, -m, W + 2 * m, H + 2 * m)
    }
    // combat, pion du tour : cases atteignables avec ses PM (au-dessus du masque, comme en 3D)
    if (reach) {
      ctx.fillStyle = PATH_COLOR[moveMode]; ctx.globalAlpha = 0.2
      for (const i of reach.keys()) ctx.fillRect((i % map.cols) * CELL + 2, Math.floor(i / map.cols) * CELL + 2, CELL - 4, CELL - 4)
      ctx.globalAlpha = 1
    }
    // aperçu de portée : teinte du pion (accent de classe), au-dessus du masque comme les cases atteignables
    if (ranged) {
      ctx.fillStyle = ranged.color; ctx.globalAlpha = 0.18
      for (const i of ranged.cells) ctx.fillRect((i % map.cols) * CELL + 2, Math.floor(i / map.cols) * CELL + 2, CELL - 4, CELL - 4)
      ctx.globalAlpha = 1
    }
    // les personnages se dessinent par-dessus l'obscurité et le brouillard : un joueur voit toujours son groupe
    for (const t of shown) if (t.playerId) drawToken(t, false)
    for (const t of shown) drawToken(t, true)

    // aperçu du clic-chemin : pastilles (couleur du mode, rouge si refusé ; une seule rouge si impossible), coût / PM sur la dernière
    if (plan && aim && !d) {
      const pts = plan.path ?? [[aim.x, aim.y]]
      ctx.fillStyle = plan.ok ? PATH_COLOR[moveMode] : PATH_BAD
      for (let i = plan.path ? 1 : 0; i < pts.length; i++) {
        ctx.beginPath(); ctx.arc((pts[i][0] + 0.5) * CELL, (pts[i][1] + 0.5) * CELL, CELL * (i === pts.length - 1 ? 0.2 : 0.12), 0, Math.PI * 2); ctx.fill()
      }
      if (plan.path && budget !== undefined) {
        const [lx, ly] = pts[pts.length - 1], text = `${plan.cost} / ${budget} PM`
        ctx.font = `600 ${CELL * 0.3}px Rajdhani, sans-serif`
        ctx.strokeStyle = 'rgba(0,0,0,.85)'; ctx.lineWidth = 4
        ctx.strokeText(text, (lx + 0.5) * CELL, (ly - 0.1) * CELL); ctx.fillText(text, (lx + 0.5) * CELL, (ly - 0.1) * CELL)
      }
    }

    // fantôme de pose (MJ, outil object) : sprite semi-transparent, case rouge si le moteur refuserait
    const ghost = isMj && tool.kind === 'object' && hover.current && toPlace(tool, hover.current)
    if (ghost) {
      const p = spritePlace(ghost), def = TILE[ghost.id], sp = sprites.get(ghost.id)
      if (sp === undefined) loadSprite(ghost.id, redraw)
      ctx.save()
      ctx.translate(p.cx * CELL, p.cy * CELL); ctx.rotate(p.angle)
      ctx.globalAlpha = 0.55
      if (sp) ctx.drawImage(sp, (-p.w / 2) * CELL, (-p.h / 2) * CELL, p.w * CELL, p.h * CELL)
      if (!objectFits(map, ghost)) { ctx.fillStyle = 'rgba(255,59,59,.6)'; ctx.fillRect((-def.w / 2) * CELL, (-def.d / 2) * CELL, def.w * CELL, def.d * CELL) }
      ctx.restore()
    }
  })

  const cellAt = (e: React.PointerEvent) => {
    const rect = canvas.current!.getBoundingClientRect(), v = view.current
    const x = Math.floor((e.clientX - rect.left - v.x) / v.scale / CELL), y = Math.floor((e.clientY - rect.top - v.y) / v.scale / CELL)
    return x >= 0 && y >= 0 && x < map.cols && y < map.rows ? { x, y } : null
  }
  // pinceau brouillard / décor / sol : n'envoie que les cases nouvelles de ce glisser (segment depuis la case précédente)
  const paint = (e: React.PointerEvent, d: Extract<Drag, { kind: 'paint' }>) => {
    const action = brushAction(tool, brushCells(map, cellAt(e), e.shiftKey, d))
    if (action) dispatch(action)
  }

  return (
    <>
      <canvas
        ref={canvas}
        className={`absolute inset-0 w-full h-full touch-none ${tool.kind === 'move' ? 'cursor-grab active:cursor-grabbing' : 'cursor-crosshair'}`}
        aria-label={`Carte ${map.name}, vue 2D`}
        onPointerDown={e => {
          if (e.button !== 0) return
          e.currentTarget.setPointerCapture(e.pointerId)
          const cell = cellAt(e)
          if (isMj && isBrush(tool)) { drag.current = { kind: 'paint', seen: new Set() }; paint(e, drag.current); return }
          if (isMj && tool.kind !== 'move') {
            const o = cell && tool.kind === 'object' && toPlace(tool, cell)
            if (o) dispatch({ type: 'placeObject', ...o })
            else if (cell && tool.kind === 'objectErase') dispatch({ type: 'removeObject', x: cell.x, y: cell.y })
            else if (cell) onCell(cell.x, cell.y)
            return
          }
          const t = cell && seen.findLast(t => t.mapId === map.id && t.x === cell.x && t.y === cell.y) // pion non vu : comme une case vide
          if (!t) { drag.current = { kind: 'pan', moved: false }; return }
          select(t.id)
          if (isMj) drag.current = { kind: 'token', id: t.id, x: t.x, y: t.y } // glisser = téléportation, MJ seulement ; un joueur clique une case
        }}
        onPointerMove={e => {
          if (isMj && tool.kind === 'object') {
            const c = cellAt(e)
            if (c?.x !== hover.current?.x || c?.y !== hover.current?.y) { hover.current = c; redraw() }
          }
          if (mover) {
            const c = cellAt(e)
            if (c?.x !== aim?.x || c?.y !== aim?.y) setAim(c)
          }
          const d = drag.current
          if (!d) return
          if (d.kind === 'pan') { view.current.x += e.movementX; view.current.y += e.movementY; d.moved ||= Math.abs(e.movementX) + Math.abs(e.movementY) > 1 }
          else if (d.kind === 'paint') return paint(e, d)
          else { const cell = cellAt(e); if (cell) Object.assign(d, cell) }
          redraw()
        }}
        onPointerUp={e => {
          const d = drag.current
          drag.current = null
          if (d?.kind === 'pan' && !d.moved) {
            // clic franc sur une case : chemin du pion (envoyé seulement si l'hôte l'accepterait), sinon désélection
            const c = cellAt(e), p = mover && c && planPath(map, seen, mover, c, moveMode, isMj, budget)
            if (mover && p?.ok && p.path) dispatch({ type: 'moveAlong', tokenId: mover.id, path: p.path, mode: moveMode })
            else select(null)
          }
          if (d?.kind === 'token') {
            const t = tokens.find(t => t.id === d.id)
            if (t && (t.x !== d.x || t.y !== d.y)) dispatch({ type: 'moveToken', tokenId: d.id, x: d.x, y: d.y })
            redraw()
          }
        }}
        onPointerLeave={() => { setAim(null); if (hover.current) { hover.current = null; redraw() } }}
        onWheel={e => {
          const rect = e.currentTarget.getBoundingClientRect(), v = view.current
          const scale = Math.min(4, Math.max(0.15, v.scale * Math.exp(-e.deltaY * 0.0015)))
          const mx = e.clientX - rect.left, my = e.clientY - rect.top
          v.x = mx - ((mx - v.x) / v.scale) * scale; v.y = my - ((my - v.y) / v.scale) * scale; v.scale = scale
          redraw()
        }}
      />
    </>
  )
}
