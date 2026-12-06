import { TILE } from '../game/tiles'
import type { MapDef, MapObject } from '../game/types'

// Rendu 2D des cartes en tuiles (Map2D) : sprites précalculés (scripts/sprites.mjs → public/sprites/<id>.webp) posés au canvas.
// Logique pure ici (testée par tiles2d.test.ts) ; le dessin est dans Map2D.tsx. Voir docs/carte.md « Cartes en tuiles en 2D ».

/** Pixels par case des sprites. */
export const SPRITE_PX = 64
/** Marge transparente (en cases) de chaque côté de l'empreinte d'un objet dans son sprite : toits et feuillages qui débordent. */
export const SPRITE_PAD = 1.25
/** Portée (en cases) de l'ombre portée vers le sud-est, flou compris : un objet touche aussi les blocs qu'atteint son ombre. */
export const SHADOW_REACH = 0.8
/** Côté (en cases) des blocs du fond 2D (un canvas hors écran par bloc). */
export const BLOCK = 16

export const spriteUrl = (id: string) => `${import.meta.env.BASE_URL}sprites/${id}.webp`

/** Empreinte après rotation (rot impair : w et d échangés). Même règle que `footprint` de Tiles3D. */
export const footprint = (o: { id: string; rot: number }) => {
  const { w, d } = TILE[o.id]
  return o.rot % 2 ? [d, w] : [w, d]
}

/**
 * Où dessiner le sprite d'un objet : centre de l'empreinte tournée (cx, cy, en cases), taille du sprite avant rotation
 * (empreinte + marge), angle canvas (horaire, rot 1 = avant vers l'ouest, comme `rotation.y = −rot·π/2` en 3D).
 */
export function spritePlace(o: MapObject) {
  const def = TILE[o.id], [w, d] = footprint(o)
  const pad = def.pad ?? SPRITE_PAD // houppier d'un arbre : marge propre au modèle
  return { cx: o.x + w / 2, cy: o.y + d / 2, w: def.w + 2 * pad, h: def.d + 2 * pad, angle: (o.rot * Math.PI) / 2 }
}

/** Objet que l'outil de pose mettrait sous la case pointée : la case pointée est au centre de l'empreinte (comme `toPlace` de Map3D). */
export function toPlace(tool: { id: string; rot: number }, c: { x: number; y: number }): MapObject | null {
  if (!TILE[tool.id]) return null
  const [w, d] = footprint(tool)
  return { x: c.x - Math.floor((w - 1) / 2), y: c.y - Math.floor((d - 1) / 2), id: tool.id, rot: tool.rot }
}

export interface Block {
  key: string
  x0: number; y0: number; w: number; h: number // cases couvertes (tronqué au bord de la carte)
  objects: MapObject[] // objets dont le sprite ou l'ombre touche le bloc, dans l'ordre de dessin (bas d'abord)
  ids: string[] // sprites nécessaires (sols + objets), sans doublon
  sig: string // contenu du bloc : change ⇔ le bloc doit être reconstruit
}

/**
 * Découpe une carte en tuiles en blocs de BLOCK × BLOCK cases. Un objet va dans chaque bloc que touche son sprite tourné
 * (marge et ombre comprises) : chaque bloc se dessine seul, sans couture. Ordre de dessin : hauteur croissante (tapis sous la table).
 * `lock` (joueur, `lockedCells`) : les objets dont la case d'ancrage est verrouillée ne sont pas dessinés (leur débord de sprite
 * et d'ombre sur une case visible voisine trahirait la zone) ; ils entrent dans `sig` au déblocage, le bloc est alors reconstruit.
 */
export function mapBlocks(map: MapDef, lock: Uint8Array | null = null): Map<string, Block> {
  // shortcut: seules les zones verrouillées sont retirées (ancre de l'objet) ; un objet sous le brouillard du MJ déborde encore sur les cases révélées voisines, filtrer aussi `revealed` si le MJ s'en sert pour cacher des bâtiments
  const { cols, rows } = map, tiles = map.tiles ?? [], out = new Map<string, Block>()
  for (let by = 0; by * BLOCK < rows; by++) for (let bx = 0; bx * BLOCK < cols; bx++) {
    const x0 = bx * BLOCK, y0 = by * BLOCK, w = Math.min(BLOCK, cols - x0), h = Math.min(BLOCK, rows - y0)
    out.set(`${bx},${by}`, { key: `${bx},${by}`, x0, y0, w, h, objects: [], ids: [], sig: '' })
  }
  const objects = (map.objects ?? []).filter(o => TILE[o.id] && !lock?.[o.y * cols + o.x]).map((o, i) => ({ o, i }))
    .sort((a, b) => TILE[a.o.id].height - TILE[b.o.id].height || a.i - b.i)
  for (const { o } of objects) {
    const p = spritePlace(o), odd = o.rot % 2, hw = (odd ? p.h : p.w) / 2, hh = (odd ? p.w : p.h) / 2
    const bx0 = Math.max(0, Math.floor((p.cx - hw) / BLOCK)), bx1 = Math.floor((p.cx + hw + SHADOW_REACH) / BLOCK)
    const by0 = Math.max(0, Math.floor((p.cy - hh) / BLOCK)), by1 = Math.floor((p.cy + hh + SHADOW_REACH) / BLOCK)
    for (let by = by0; by <= by1; by++) for (let bx = bx0; bx <= bx1; bx++) out.get(`${bx},${by}`)?.objects.push(o)
  }
  for (const b of out.values()) {
    const ids = new Set<string>(), sig: string[] = []
    for (let y = b.y0; y < b.y0 + b.h; y++) for (let x = b.x0; x < b.x0 + b.w; x++) {
      const id = tiles[y * cols + x] ?? ''
      sig.push(id)
      if (TILE[id]) ids.add(id)
    }
    for (const o of b.objects) { ids.add(o.id); sig.push(`${o.x},${o.y},${o.id},${o.rot}`) }
    b.ids = [...ids]
    b.sig = sig.join('|')
  }
  return out
}

/**
 * Blocs à dessiner : ceux qui touchent la vue (rectangle en cases), sauf, pour un joueur, ceux dont toutes les cases sont
 * verrouillées (`lockedCells`) : ni construits ni chargés, le masque les couvre de toute façon. Le MJ voit tout.
 */
export function blocksToDraw(blocks: Map<string, Block>, cols: number, lock: Uint8Array | null, isMj: boolean,
  view: { x0: number; y0: number; x1: number; y1: number }): Block[] {
  const out: Block[] = []
  for (const b of blocks.values()) {
    if (b.x0 + b.w <= view.x0 || b.y0 + b.h <= view.y0 || b.x0 >= view.x1 || b.y0 >= view.y1) continue
    if (!isMj && lock && allLocked(b, cols, lock)) continue
    out.push(b)
  }
  return out
}
function allLocked(b: Block, cols: number, lock: Uint8Array) {
  for (let y = b.y0; y < b.y0 + b.h; y++) for (let x = b.x0; x < b.x0 + b.w; x++) if (!lock[y * cols + x]) return false
  return true
}

/**
 * Clés à retirer du cache des blocs (`entries` = [clé, octets], du plus ancien au plus récent) : au-delà de `budget` octets,
 * les plus anciennes d'abord, jamais une clé de `keep` (blocs dessinés à cette image : les évincer les ferait reconstruire en boucle).
 * Les blocs visibles peuvent donc dépasser le budget (à 64 px par case, au plus une trentaine de blocs sur un écran 4K).
 */
export function toEvict(entries: [string, number][], keep: ReadonlySet<string>, budget: number): string[] {
  let total = entries.reduce((a, [, n]) => a + n, 0)
  const out: string[] = []
  for (const [k, n] of entries) {
    if (total <= budget) break
    if (!keep.has(k)) { out.push(k); total -= n }
  }
  return out
}

/** Résolution (px par case) du canvas d'un bloc selon la taille d'une case à l'écran (px physiques) : net de près, léger de loin. */
export const blockRes = (cellPx: number) => (cellPx > 40 ? SPRITE_PX : cellPx > 16 ? SPRITE_PX / 2 : SPRITE_PX / 4)

/** Au-delà de ce côté (en cases), une carte est « grande » (2D et 3D) : la vue du joueur suit son groupe ; en 3D, ombre du soleil glissante, dpr 1. */
export const BIG_MAP = 40
/** Grande carte suivie : cases sur le petit côté de la zone libre de l'écran au cadrage initial (la 3D, elle, cadre par `FOLLOW_OFFSET` de Map3D). */
export const FOLLOW_CELLS = 30
