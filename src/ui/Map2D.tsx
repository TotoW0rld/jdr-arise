import { useEffect, useReducer, useRef, useState } from 'react'
import { activeMap, activeTokenId } from '../game/reducer'
import { PROPS, type PropKind, type Token } from '../game/types'
import { isVisible, lightSources } from '../game/vision'
import { dispatch } from '../net/session'
import { TURN_COLOR, brushAction, brushCells, shownProps, tokenLook, type MapProps } from './map'

const CELL = 48
type Drag = { kind: 'pan'; moved: boolean } | { kind: 'token'; id: string; x: number; y: number } | { kind: 'paint'; seen: Set<number> }

// Décor vu du dessus, dessiné dans une case unité (0..1). Couleurs : voir design.md « Décor de carte ».
const poly = (c: CanvasRenderingContext2D, pts: number[]) => {
  c.beginPath(); c.moveTo(pts[0], pts[1])
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1])
  c.closePath(); c.fill(); c.stroke()
}
const disc = (c: CanvasRenderingContext2D, x: number, y: number, r: number) => { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); c.stroke() }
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

export function Map2D({ state, assets, me, selected, select, tool, onCell }: MapProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const shade = useRef<HTMLCanvasElement>(null) // calque obscurité + brouillard
  const view = useRef({ scale: 1, x: 0, y: 0 })
  const drag = useRef<Drag | null>(null)
  const [, redraw] = useReducer((n: number) => n + 1, 0)
  const [img, setImg] = useState<HTMLImageElement | null>(null)

  const map = activeMap(state)
  const isMj = me.role === 'mj'
  const tokens = state.tokens.filter(t => t.mapId === map.id)
  const shown = tokens.filter(t => isMj || t.playerId || isVisible(map, tokens, t.x, t.y))
  const src = map.imageId ? assets[map.imageId] : undefined

  useEffect(() => {
    setImg(null)
    if (!src) return
    const i = new Image()
    i.onload = () => setImg(i)
    i.src = src
  }, [src])

  // cadre la carte entière quand elle change
  useEffect(() => {
    const cv = canvas.current!
    const top = 56, h = cv.clientHeight - top - 180 // zone laissée libre par la barre du haut et le HUD
    const scale = Math.min(cv.clientWidth / (map.cols * CELL), h / (map.rows * CELL)) * 0.95
    view.current = { scale, x: (cv.clientWidth - map.cols * CELL * scale) / 2, y: top + (h - map.rows * CELL * scale) / 2 }
    redraw()
  }, [map.id, map.cols, map.rows])

  useEffect(() => {
    const ro = new ResizeObserver(redraw)
    ro.observe(canvas.current!)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    const cv = canvas.current!, sh = shade.current!
    const dpr = window.devicePixelRatio || 1
    const w = cv.clientWidth, h = cv.clientHeight
    for (const c of [cv, sh]) if (c.width !== w * dpr || c.height !== h * dpr) { c.width = w * dpr; c.height = h * dpr }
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
    ctx.strokeStyle = map.mode === 'scene' ? 'rgba(255,255,255,.03)' : 'rgba(255,255,255,.09)' // scène : grille à peine visible
    ctx.lineWidth = 1 / v.scale
    ctx.beginPath()
    for (let x = 0; x <= map.cols; x++) { ctx.moveTo(x * CELL, 0); ctx.lineTo(x * CELL, H) }
    for (let y = 0; y <= map.rows; y++) { ctx.moveTo(0, y * CELL); ctx.lineTo(W, y * CELL) }
    ctx.stroke()

    for (const p of shownProps(map, tokens, isMj)) {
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

    ctx.font = `${CELL * 0.5}px sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    for (const l of map.lights) if (isMj || isVisible(map, tokens, l.x, l.y)) ctx.fillText('🔥', (l.x + 0.5) * CELL, (l.y + 0.5) * CELL)

    const active = activeTokenId(state)
    const d = drag.current
    const drawToken = (t: Token, overlay: boolean) => {
      const at = d?.kind === 'token' && d.id === t.id ? d : t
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

    if (map.vision !== 'jour' || map.fog) {
      const s = sh.getContext('2d')!
      s.setTransform(1, 0, 0, 1, 0, 0)
      s.clearRect(0, 0, sh.width, sh.height)
      place(s)
      if (map.vision !== 'jour') {
        s.globalCompositeOperation = 'source-over'
        s.fillStyle = `rgba(0,0,0,${isMj ? 0.35 : map.vision === 'obscurite' ? 1 : 0.86})`
        s.fillRect(0, 0, W, H)
        s.globalCompositeOperation = 'destination-out'
        for (const l of lightSources(map, tokens)) {
          const cx = (l.x + 0.5) * CELL, cy = (l.y + 0.5) * CELL, r = (l.radius + 0.5) * CELL
          const g = s.createRadialGradient(cx, cy, r * 0.55, cx, cy, r)
          g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)')
          s.fillStyle = g
          s.beginPath(); s.arc(cx, cy, r, 0, Math.PI * 2); s.fill()
        }
        s.globalCompositeOperation = 'source-over'
      }
      if (map.fog) {
        s.fillStyle = isMj ? 'rgba(10,14,22,.4)' : '#05070b'
        for (let i = 0; i < map.revealed.length; i++)
          if (map.revealed[i] !== '1') s.fillRect((i % map.cols) * CELL - 0.5, Math.floor(i / map.cols) * CELL - 0.5, CELL + 1, CELL + 1)
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.drawImage(sh, 0, 0)
      place(ctx)
    }
    // les personnages se dessinent par-dessus l'obscurité et le brouillard : un joueur voit toujours son groupe
    for (const t of shown) if (t.playerId) drawToken(t, false)
    for (const t of shown) drawToken(t, true)
  })

  const cellAt = (e: React.PointerEvent) => {
    const rect = canvas.current!.getBoundingClientRect(), v = view.current
    const x = Math.floor((e.clientX - rect.left - v.x) / v.scale / CELL), y = Math.floor((e.clientY - rect.top - v.y) / v.scale / CELL)
    return x >= 0 && y >= 0 && x < map.cols && y < map.rows ? { x, y } : null
  }
  // pinceau brouillard / décor : n'envoie que les cases nouvelles de ce glisser
  const paint = (e: React.PointerEvent, d: Extract<Drag, { kind: 'paint' }>) => {
    const cell = cellAt(e)
    const action = cell && brushAction(tool, brushCells(map, cell.x, cell.y, e.shiftKey, d.seen))
    if (action) dispatch(action)
  }

  return (
    <>
      <canvas ref={shade} className="hidden" />
      <canvas
        ref={canvas}
        className={`absolute inset-0 w-full h-full touch-none ${tool.kind === 'move' ? 'cursor-grab active:cursor-grabbing' : 'cursor-crosshair'}`}
        aria-label={`Carte ${map.name}, vue 2D`}
        onPointerDown={e => {
          if (e.button !== 0) return
          e.currentTarget.setPointerCapture(e.pointerId)
          const cell = cellAt(e)
          if (isMj && (tool.kind === 'fog' || tool.kind === 'prop')) { drag.current = { kind: 'paint', seen: new Set() }; paint(e, drag.current); return }
          if (isMj && tool.kind !== 'move') { if (cell) onCell(cell.x, cell.y); return }
          const t = cell && shown.findLast(t => t.x === cell.x && t.y === cell.y)
          if (!t) { drag.current = { kind: 'pan', moved: false }; return }
          select(t.id)
          if (isMj || t.playerId === me.id) drag.current = { kind: 'token', id: t.id, x: t.x, y: t.y }
        }}
        onPointerMove={e => {
          const d = drag.current
          if (!d) return
          if (d.kind === 'pan') { view.current.x += e.movementX; view.current.y += e.movementY; d.moved ||= Math.abs(e.movementX) + Math.abs(e.movementY) > 1 }
          else if (d.kind === 'paint') return paint(e, d)
          else { const cell = cellAt(e); if (cell) Object.assign(d, cell) }
          redraw()
        }}
        onPointerUp={() => {
          const d = drag.current
          drag.current = null
          if (d?.kind === 'pan' && !d.moved) select(null)
          if (d?.kind === 'token') {
            const t = tokens.find(t => t.id === d.id)
            if (t && (t.x !== d.x || t.y !== d.y)) dispatch({ type: 'moveToken', tokenId: d.id, x: d.x, y: d.y })
            redraw()
          }
        }}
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
