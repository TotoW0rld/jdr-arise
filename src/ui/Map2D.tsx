import { useEffect, useReducer, useRef, useState } from 'react'
import { activeMap, activeTokenId } from '../game/reducer'
import type { Token } from '../game/types'
import { isVisible, lightSources } from '../game/vision'
import { dispatch } from '../net/session'
import { TURN_COLOR, tokenLook, type MapProps } from './map'

const CELL = 48
type Drag = { kind: 'pan'; moved: boolean } | { kind: 'token'; id: string; x: number; y: number } | { kind: 'fog'; seen: Set<number> }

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
    ctx.strokeStyle = 'rgba(255,255,255,.09)'
    ctx.lineWidth = 1 / v.scale
    ctx.beginPath()
    for (let x = 0; x <= map.cols; x++) { ctx.moveTo(x * CELL, 0); ctx.lineTo(x * CELL, H) }
    for (let y = 0; y <= map.rows; y++) { ctx.moveTo(0, y * CELL); ctx.lineTo(W, y * CELL) }
    ctx.stroke()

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
  const paint = (e: React.PointerEvent, d: Extract<Drag, { kind: 'fog' }>) => {
    const cell = cellAt(e)
    if (!cell || tool.kind !== 'fog') return
    const cells: number[] = []
    const r = e.shiftKey ? 1 : 0 // Maj = pinceau 3×3
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const x = cell.x + dx, y = cell.y + dy, i = y * map.cols + x
      if (x >= 0 && y >= 0 && x < map.cols && y < map.rows && !d.seen.has(i)) { d.seen.add(i); cells.push(i) }
    }
    if (cells.length) dispatch({ type: 'fogPaint', cells, reveal: tool.reveal })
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
          if (isMj && tool.kind === 'fog') { drag.current = { kind: 'fog', seen: new Set() }; paint(e, drag.current); return }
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
          else if (d.kind === 'fog') return paint(e, d)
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
