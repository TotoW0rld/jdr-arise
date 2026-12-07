import { useEffect, useState } from 'react'
import { activeMap, tokenHp, tokenName } from '../game/reducer'
import { uid } from '../game/rules'
import { sampleVillage } from '../game/sampleVillage'
import { sampleTavern } from '../game/sampleTavern'
import { sampleAlley } from '../game/sampleAlley'
import { sampleBigVillage } from '../game/sampleBigVillage'
import { TILE, TILES, type TileCat, type TileDef } from '../game/tiles'
import { mapZones } from '../game/vision'
import { ITEM_MODELS, ITEM_PRESETS, WEAPON_DICE, itemModel, type ItemModelId } from '../game/items'
import { PROPS, SLOTS, VISION, type GameState, type MapMode, type MapProp, type Player, type PropKind, type Slot, type Vision } from '../game/types'
import { addAsset, currentSave, dispatch, useSession } from '../net/session'
import { detectFromImage, gridFromName } from './autoDecor'
import { Btn, Modal, ModelField, Win, download, readFile } from './kit'
import type { MonsterDraft, Tool } from './map'
import { sampleMap } from './sampleMap'

type Tab = 'combat' | 'carte' | 'tresors' | 'scenario' | 'session'
const Field = ({ label, children, className = '' }: { label: string; children: React.ReactNode; className?: string }) => (
  <label className={`block ${className}`}><span className="label">{label}</span>{children}</label>
)

const TILE_CATS: [TileCat, string][] = [['medieval', 'Médiéval'], ['sauvage', 'Nature'], ['village', 'Village'], ['nature', 'Nature simple'], ['chateau', 'Château'], ['donjon', 'Donjon']]
const COVER_MARK = { aucun: '', partiel: ' ◐', total: ' ●' }
/** Quart de tour suivant de l'objet en main (si son modèle se tourne). */
const rotated = (t: Tool): Tool => (t.kind === 'object' && TILE[t.id]?.rot ? { ...t, rot: (t.rot + 1) % 4 } : t)
const tileTitle = (t: TileDef) => `${t.label}${t.w * t.d > 1 ? ` (${t.w}×${t.d} cases)` : ''}${t.cover !== 'aucun' ? `, couvert ${t.cover}` : ''}`

/** Réduit l'image importée pour qu'elle voyage vite entre les joueurs. */
async function loadMapImage(file: File) {
  const img = new Image()
  img.src = await readFile(file, 'dataURL')
  await img.decode()
  const k = Math.min(1, 2048 / Math.max(img.width, img.height))
  const cv = document.createElement('canvas')
  cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k)
  cv.getContext('2d')!.drawImage(img, 0, 0, cv.width, cv.height)
  return { data: cv.toDataURL('image/jpeg', 0.85), ratio: img.height / img.width }
}

/**
 * Fenêtre d'initiative du MJ (préparation `prepareCombat`) : valeurs reçues ou saisies, jet pour un pion, ordre ↑/↓.
 * Tant que le MJ n'a pas réordonné, l'ordre suit les valeurs (le moteur trie) ; sinon l'ordre choisi part dans `beginCombat`.
 */
export function InitiativeWin({ state, onClose }: { state: GameState; onClose: () => void }) {
  const entries = state.initiative!.entries
  const [manual, setManual] = useState<string[] | null>(null)
  const sorted = Object.keys(entries).sort((a, b) => (entries[b] ?? -1000) - (entries[a] ?? -1000))
  const order = manual ? [...manual.filter(id => id in entries), ...sorted.filter(id => !manual.includes(id))] : sorted
  const swap = (i: number, j: number) => { const o = [...order]; [o[i], o[j]] = [o[j], o[i]]; setManual(o) }
  const commit = (tokenId: string, raw: string) => {
    const value = raw.trim() === '' ? null : Math.trunc(+raw)
    if (value !== entries[tokenId] && (value === null || Number.isFinite(value))) dispatch({ type: 'setInitiative', tokenId, value })
  }
  const waiting = order.filter(id => entries[id] === null).length
  return (
    <Modal title="Initiative" onClose={onClose}>
      <p className="text-sm text-dim mb-2">Les joueurs lancent leur initiative de leur côté. Tu peux saisir, corriger, lancer pour un pion ou changer l'ordre.</p>
      <ol className="space-y-1">
        {order.map((id, i) => {
          const t = state.tokens.find(t => t.id === id)
          const v = entries[id]
          const name = t ? tokenName(state, t) : id
          return (
            <li key={id} className="flex items-center gap-1.5 border border-line px-2 py-1">
              <span className="font-mono text-dim w-5 text-right">{i + 1}</span>
              <span className="flex-1 min-w-0 truncate"><b>{name}</b> <span className="label">{t?.monster ? 'Monstre' : t?.playerId ? `Joueur · ${state.players[t.playerId]?.name ?? ''}` : 'Pion'}</span></span>
              {v === null && <span className="text-xs text-gold">en attente</span>}
              <input key={String(v)} type="number" min={-99} max={999} className="input w-16!" aria-label={`Initiative de ${name}`} defaultValue={v ?? ''} placeholder="—"
                onBlur={e => commit(id, e.target.value)} onKeyDown={e => e.key === 'Enter' && e.currentTarget.blur()} />
              <Btn className="px-1.5!" aria-label={`Lancer l'initiative de ${name}`} title="Lancer (d20 + bonus)" onClick={() => dispatch({ type: 'rollInitiativeFor', tokenId: id })}>🎲</Btn>
              <Btn className="px-1.5!" aria-label={`Effacer l'initiative de ${name}`} title="Effacer (le joueur peut relancer)" disabled={v === null} onClick={() => dispatch({ type: 'setInitiative', tokenId: id, value: null })}>✕</Btn>
              <Btn className="px-1.5!" aria-label={`Monter ${name}`} disabled={i === 0} onClick={() => swap(i, i - 1)}>↑</Btn>
              <Btn className="px-1.5!" aria-label={`Descendre ${name}`} disabled={i === order.length - 1} onClick={() => swap(i, i + 1)}>↓</Btn>
            </li>
          )
        })}
      </ol>
      <p className="text-xs text-dim mt-2">
        {manual ? 'Ordre choisi à la main.' : 'Ordre : du plus haut au plus bas.'}
        {waiting > 0 && ` ${waiting} en attente : tirés automatiquement au début du combat.`}
      </p>
      <div className="flex flex-wrap justify-end gap-1.5 mt-3">
        <Btn danger onClick={() => dispatch({ type: 'cancelInitiative' })}>Annuler</Btn>
        <Btn onClick={() => dispatch({ type: 'startCombat' })}>Tout tirer automatiquement</Btn>
        <Btn on onClick={() => dispatch({ type: 'beginCombat', order: manual ? order : undefined })}>Commencer le combat</Btn>
      </div>
    </Modal>
  )
}

function Combat({ state, selected, tool, setTool, openInit }: { state: GameState; selected: string | null; tool: Tool; setTool: (t: Tool) => void; openInit: () => void }) {
  const map = activeMap(state)
  const tokens = state.tokens.filter(t => t.mapId === map.id)
  const sel = tokens.find(t => t.id === selected)
  const [amount, setAmount] = useState(5)
  const [xp, setXp] = useState('')
  const [m, setM] = useState<MonsterDraft>({ name: 'Gobelin', hp: 12, init: 0, xp: 50, atk: '1d6' })
  const set = (patch: Partial<MonsterDraft>) => { const next = { ...m, ...patch }; setM(next); if (tool.kind === 'monster') setTool({ kind: 'monster', monster: next }) }
  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        {state.initiative ? (
          <Btn on className="w-full py-1.5" onClick={openInit}>⚔ Initiative en cours (ouvrir)</Btn>
        ) : !state.combat ? (
          <Btn on className="w-full py-1.5" onClick={() => { openInit(); dispatch({ type: 'prepareCombat' }) }}>⚔ Lancer le combat (initiative)</Btn>
        ) : (
          <>
            <Btn on className="w-full py-1.5" onClick={() => dispatch({ type: 'endTurn' })}>Tour suivant ›</Btn>
            <div className="flex gap-1.5 items-end">
              <Field label="XP à répartir" className="flex-1">
                <input type="number" min={0} className="input" value={xp} placeholder={String(state.combat.xpPool)} onChange={e => setXp(e.target.value)} />
              </Field>
              <Btn onClick={() => { dispatch({ type: 'endCombat', xp: xp === '' ? undefined : +xp }); setXp('') }}>Fin du combat</Btn>
            </div>
            <p className="text-xs text-dim">Cagnotte : {state.combat.xpPool} XP (monstres vaincus), partagée entre les joueurs engagés.</p>
          </>
        )}
        <Btn className="w-full" onClick={() => confirm('Repos long : restaurer PV/MP et cooldowns de tous les joueurs ?') && dispatch({ type: 'rest' })}>🌙 Repos long</Btn>
      </div>

      <div className="border border-line p-2">
        <div className="label mb-1">Token sélectionné</div>
        {!sel ? <p className="text-sm text-dim">Cliquez un token sur la carte ou dans la liste.</p> : (
          <div className="space-y-1.5">
            <div className="flex justify-between"><span className="font-bold">{tokenName(state, sel)}</span><span className="font-mono text-hp">{tokenHp(state, sel).join(' / ')} PV</span></div>
            <div className="flex gap-1.5">
              <input type="number" min={1} aria-label="Montant" className="input w-16!" value={amount} onChange={e => setAmount(Math.max(1, +e.target.value || 1))} />
              <Btn danger className="flex-1" onClick={() => dispatch({ type: 'applyHp', tokenId: sel.id, delta: -amount })}>− Dégâts</Btn>
              <Btn className="flex-1" onClick={() => dispatch({ type: 'applyHp', tokenId: sel.id, delta: amount })}>+ Soin</Btn>
            </div>
            <div className="flex gap-1.5">
              <Btn className="flex-1" on={sel.light > 0} onClick={() => dispatch({ type: 'setLight', tokenId: sel.id, on: !sel.light })}>🔥 Torche</Btn>
              {sel.monster && <Btn danger className="flex-1" onClick={() => dispatch({ type: 'removeToken', tokenId: sel.id })}>Retirer</Btn>}
            </div>
            <ModelField label="Importer une figurine" model={sel.monster?.model ?? (sel.playerId ? state.players[sel.playerId]?.model : undefined)}
              onChange={model => dispatch({ type: 'setModel', tokenId: sel.id, model })} />
            {sel.monster && (
              <div>
                <div className="label">Attaquer ({sel.monster.atk}) →</div>
                <div className="flex flex-wrap gap-1 mt-0.5">
                  {tokens.filter(t => t.playerId).map(t => <Btn key={t.id} danger onClick={() => dispatch({ type: 'monsterAttack', tokenId: sel.id, targetId: t.id })}>{tokenName(state, t)}</Btn>)}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="border border-line p-2 space-y-1.5">
        <div className="label">Nouveau monstre</div>
        <div className="grid grid-cols-4 gap-1.5">
          <Field label="Nom" className="col-span-4"><input className="input" value={m.name} maxLength={30} onChange={e => set({ name: e.target.value })} /></Field>
          <Field label="PV"><input type="number" min={1} className="input" value={m.hp} onChange={e => set({ hp: +e.target.value })} /></Field>
          <Field label="Init"><input type="number" className="input" value={m.init} onChange={e => set({ init: +e.target.value })} /></Field>
          <Field label="XP"><input type="number" min={0} className="input" value={m.xp} onChange={e => set({ xp: +e.target.value })} /></Field>
          <Field label="Attaque"><input className="input" value={m.atk} onChange={e => set({ atk: e.target.value })} /></Field>
        </div>
        <ModelField label="Figurine 3D (.glb, facultatif)" model={m.model} onChange={model => set({ model: model ?? undefined })} />
        <Btn className="w-full" on={tool.kind === 'monster'} onClick={() => setTool(tool.kind === 'monster' ? { kind: 'move' } : { kind: 'monster', monster: m })}>
          {tool.kind === 'monster' ? 'Cliquez une case de la carte… (annuler)' : 'Placer sur la carte'}
        </Btn>
      </div>
    </div>
  )
}

function Carte({ state, tool, setTool }: { state: GameState; tool: Tool; setTool: (t: Tool) => void }) {
  const map = activeMap(state)
  const [error, setError] = useState('')
  const { assets } = useSession()
  const src = map.imageId ? assets[map.imageId] : undefined
  const [busy, setBusy] = useState(false)
  const [detectError, setDetectError] = useState('')
  // décor d'avant la détection, pour « Annuler » ; oublié quand la carte active change
  const [detected, setDetected] = useState<{ prev: MapProp[]; props: MapProp[] } | null>(null)
  const [shownFor, setShownFor] = useState(map.id)
  if (shownFor !== map.id) { setShownFor(map.id); setDetected(null); setDetectError('') }
  const detect = async () => {
    if (!src) return
    setBusy(true)
    try {
      const props = await detectFromImage(src, map.cols, map.rows)
      if (activeMap(currentSave().state).id !== map.id) return // carte changée pendant l'analyse
      setDetected({ prev: map.props ?? [], props })
      dispatch({ type: 'setProps', props })
      setDetectError('')
    } catch (err) { setDetectError((err as Error).message || 'Détection impossible') } finally { setBusy(false) }
  }
  const fogTool = (reveal: boolean): Tool => (tool.kind === 'fog' && tool.reveal === reveal ? { kind: 'move' } : { kind: 'fog', reveal })
  const propOn = (prop: PropKind | null) => tool.kind === 'prop' && tool.prop === prop
  const propTool = (prop: PropKind | null): Tool => (propOn(prop) ? { kind: 'move' } : { kind: 'prop', prop })
  const mode = map.mode ?? 'grille'
  const tuiles = mode === 'tuiles'
  const [cat, setCat] = useState<TileCat>('medieval')
  const [size, setSize] = useState({ cols: 24, rows: 18 })
  const clampSize = (n: number) => Math.min(100, Math.max(4, Math.round(n) || 4))
  const tileOn = (t: TileDef) => (t.kind === 'sol' ? tool.kind === 'tile' : tool.kind === 'object') && 'id' in tool && tool.id === t.id
  const tileTool = (t: TileDef): Tool => (tileOn(t) ? { kind: 'move' } : t.kind === 'sol' ? { kind: 'tile', id: t.id } : { kind: 'object', id: t.id, rot: 0 })
  const eraseOn = tool.kind === 'tile' && tool.id === null
  const zones = mapZones(map)
  return (
    <div className="space-y-3">
      <div>
        <div className="label mb-1">Cartes</div>
        <ul className="space-y-1">
          {state.maps.map(m => (
            <li key={m.id} className="flex gap-1.5">
              <Btn className="flex-1 justify-start! truncate" on={m.id === map.id} onClick={() => dispatch({ type: 'setActiveMap', id: m.id })}>{m.name}</Btn>
              {m.id !== map.id && <Btn danger aria-label={`Supprimer ${m.name}`} onClick={() => confirm(`Supprimer la carte « ${m.name} » et ses monstres ?`) && dispatch({ type: 'removeMap', id: m.id })}>✕</Btn>}
            </li>
          ))}
        </ul>
        <div className="flex gap-1.5 mt-1.5">
          <label className="btn flex-1">
            Importer une image
            <input type="file" accept="image/*" className="sr-only" onChange={async e => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (!file) return
              try {
                const { data, ratio } = await loadMapImage(file)
                dispatch({ type: 'addMap', name: file.name.replace(/\.[^.]+$/, ''), imageId: addAsset(data), ...(gridFromName(file.name) ?? { cols: 24, rows: Math.round(24 * ratio) }) })
                setError('')
              } catch (err) { setError((err as Error).message || 'Image illisible') }
            }} />
          </label>
          <Btn onClick={() => dispatch({ type: 'addMap', name: `Carte ${state.maps.length + 1}`, imageId: null, cols: 24, rows: 16 })}>Carte vide</Btn>
        </div>
        <Btn className="w-full mt-1.5" onClick={() => {
          try {
            const { dataUrl, cols, rows, props } = sampleMap()
            dispatch({ type: 'addMap', name: "Carte d'exemple", imageId: addAsset(dataUrl), cols, rows, props, mode: 'grille' })
            setError('')
          } catch (err) { setError((err as Error).message || 'Carte d\'exemple indisponible') }
        }}>Charger la carte d'exemple</Btn>
        <div className="border border-line p-2 mt-1.5 space-y-1.5">
          <div className="label">Carte en tuiles 3D</div>
          <div className="grid grid-cols-2 gap-1.5">
            <Field label="Colonnes"><input type="number" min={4} max={100} className="input" value={size.cols} onChange={e => setSize({ ...size, cols: +e.target.value })} /></Field>
            <Field label="Lignes"><input type="number" min={4} max={100} className="input" value={size.rows} onChange={e => setSize({ ...size, rows: +e.target.value })} /></Field>
          </div>
          <Btn className="w-full" onClick={() => dispatch({ type: 'addMap', name: `Carte ${state.maps.length + 1}`, imageId: null, cols: clampSize(size.cols), rows: clampSize(size.rows), mode: 'tuiles', tiles: [] })}>Nouvelle carte en tuiles</Btn>
          <Btn className="w-full" onClick={() => dispatch({ type: 'addMap', ...sampleVillage(), imageId: null, mode: 'tuiles' })}>Village de l'étage 1 (exemple)</Btn>
          <Btn className="w-full" onClick={() => dispatch({ type: 'addMap', ...sampleTavern(), imageId: null, mode: 'tuiles' })}>Taverne (exemple)</Btn>
          <Btn className="w-full" onClick={() => dispatch({ type: 'addMap', ...sampleAlley(), imageId: null, mode: 'tuiles' })}>Allée du village (exemple)</Btn>
          <Btn className="w-full" onClick={() => dispatch({ type: 'addMap', ...sampleBigVillage(), imageId: null, mode: 'tuiles' })}>Village de l'étage 1 (grand)</Btn>
        </div>
        {error && <p role="alert" className="text-hp text-sm mt-1">{error}</p>}
      </div>

      <div className="grid grid-cols-2 gap-1.5" key={map.id}>
        <Field label="Nom" className="col-span-2"><input className="input" defaultValue={map.name} maxLength={40} onBlur={e => dispatch({ type: 'updateMap', id: map.id, patch: { name: e.target.value } })} /></Field>
        <Field label="Grille : colonnes"><input type="number" min={4} max={100} className="input" defaultValue={map.cols} onBlur={e => +e.target.value !== map.cols && dispatch({ type: 'updateMap', id: map.id, patch: { cols: +e.target.value } })} /></Field>
        <Field label="Grille : lignes"><input type="number" min={4} max={100} className="input" defaultValue={map.rows} onBlur={e => +e.target.value !== map.rows && dispatch({ type: 'updateMap', id: map.id, patch: { rows: +e.target.value } })} /></Field>
        <p className="col-span-2 text-xs text-dim">{tuiles ? 'Agrandir garde les sols et objets en place ; réduire retire ce qui dépasse.' : "Ajustez colonnes/lignes pour caler la grille sur l'image."} Cela réinitialise le brouillard.</p>
      </div>

      <div>
        <div className="label mb-1">Type de carte</div>
        {tuiles ? <p className="text-sm">Tuiles 3D <span className="text-dim text-xs">· fixé à la création</span></p> : <>
        <div className="grid grid-cols-2 gap-1">
          {([['grille', 'Grille (combat)'], ['scene', 'Scène (lieu)']] as [MapMode, string][]).map(([v, label]) =>
            <Btn key={v} className="text-xs" on={mode === v} onClick={() => dispatch({ type: 'updateMap', id: map.id, patch: { mode: v } })}>{label}</Btn>)}
        </div>
        <p className="text-xs text-dim mt-1">Scène : l'image sert de décor de fond, sans grille de combat.</p>
        </>}
      </div>

      {tuiles && (
        <div>
          <div className="label mb-1">Palette</div>
          <div className="grid grid-cols-3 gap-px" role="tablist" aria-label="Catégorie de tuiles">
            {TILE_CATS.map(([c, l]) => <Btn key={c} role="tab" aria-selected={cat === c} on={cat === c} className="px-0! text-[11px]!" onClick={() => setCat(c)}>{l}</Btn>)}
          </div>
          {(['sol', 'objet'] as const).map(kind => (
            <div key={kind}>
              <div className="label mt-1.5 mb-1">{kind === 'sol' ? 'Sols' : 'Objets'}</div>
              <div className="grid grid-cols-2 gap-1 max-h-44 overflow-y-auto pr-0.5">
                {TILES.filter(t => t.cat === cat && t.kind === kind).map(t => (
                  <Btn key={t.id} className="text-xs justify-start! truncate" title={tileTitle(t)} on={tileOn(t)} onClick={() => setTool(tileTool(t))}>
                    {t.label}{t.w * t.d > 1 && <span className="text-dim"> {t.w}×{t.d}</span>}<span className="text-gold">{COVER_MARK[t.cover]}</span>
                  </Btn>
                ))}
              </div>
            </div>
          ))}
          <div className="grid grid-cols-2 gap-1 mt-1.5">
            <Btn className="text-xs" on={eraseOn} onClick={() => setTool(eraseOn ? { kind: 'move' } : { kind: 'tile', id: null })}>Gomme sol</Btn>
            <Btn className="text-xs" on={tool.kind === 'objectErase'} onClick={() => setTool(tool.kind === 'objectErase' ? { kind: 'move' } : { kind: 'objectErase' })}>Gomme objet</Btn>
          </div>
          {tool.kind === 'object' && (
            <Btn className="w-full mt-1.5" disabled={!TILE[tool.id]?.rot} onClick={() => setTool(rotated(tool))}>⟳ Tourner (R) · {tool.rot * 90}°</Btn>
          )}
          <p className="text-xs text-dim mt-1">Sol : glisser pour peindre, Maj = 3×3. Objet : clic pour poser, R pour tourner. <span className="text-gold">◐</span> couvert partiel, <span className="text-gold">●</span> total.</p>
        </div>
      )}

      {!tuiles && <div>
        <div className="label mb-1">Décor (couvert)</div>
        <div className="grid grid-cols-2 gap-1">
          {(Object.keys(PROPS) as PropKind[]).map(k => (
            <Btn key={k} className="text-xs" on={propOn(k)} onClick={() => setTool(propTool(k))}>{PROPS[k].label}{PROPS[k].cover !== 'aucun' && <span className="text-dim"> · {PROPS[k].cover}</span>}</Btn>
          ))}
          <Btn className="text-xs col-span-2" on={propOn(null)} onClick={() => setTool(propTool(null))}>Gomme</Btn>
        </div>
        <p className="text-xs text-dim mt-1">Glissez sur la carte pour peindre, Maj = 3×3. Couvert visuel seulement.</p>
        {src && <>
          <Btn className="w-full mt-1.5" disabled={busy} onClick={detect}>{busy ? 'Analyse…' : 'Détecter le décor automatiquement'}</Btn>
          <p className="text-xs text-dim mt-1">Réglez d'abord colonnes/lignes pour caler la grille sur l'image. Remplace tout le décor de la carte.</p>
        </>}
        {detectError && <p role="alert" className="text-hp text-sm mt-1">{detectError}</p>}
        {detected && <>
          <p className="text-sm mt-1">{detected.props.length ? (Object.keys(PROPS) as PropKind[]).map(k => [detected.props.filter(p => p.kind === k).length, PROPS[k].label] as const).filter(([n]) => n).sort((a, b) => b[0] - a[0]).map(([n, l]) => `${n} ${l}`).join(' · ') : 'Aucun décor détecté'}</p>
          <Btn className="w-full mt-1.5" onClick={() => { dispatch({ type: 'setProps', props: detected.prev }); setDetected(null) }}>Annuler la détection</Btn>
        </>}
      </div>}

      <div>
        <div className="label mb-1">Visibilité des joueurs</div>
        <div className="grid grid-cols-3 gap-1">
          {(Object.keys(VISION) as Vision[]).map(v => <Btn key={v} className="px-1! text-xs" on={map.vision === v} onClick={() => dispatch({ type: 'updateMap', id: map.id, patch: { vision: v } })}>{VISION[v].label}</Btn>)}
        </div>
        <Btn className="w-full mt-1.5" on={tool.kind === 'light'} onClick={() => setTool(tool.kind === 'light' ? { kind: 'move' } : { kind: 'light' })}>🔥 Poser / retirer une torche</Btn>
        <p className="text-xs text-dim mt-1">Pénombre : vision à 6 cases. Grotte sombre : 1 case, sauf torche (rayon 5). La torche d'un token s'active depuis l'onglet Combat ou le HUD du joueur.</p>
      </div>

      <div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-accent" checked={!!map.explore} onChange={e => dispatch({ type: 'updateMap', id: map.id, patch: { explore: e.target.checked } })} />Exploration par zones</label>
        <p className="text-xs text-dim mt-1">Les joueurs ne voient et n'atteignent une zone qu'en s'en approchant. Sans zones définies : blocs de 16×16.</p>
        {zones.length > 0 && <>
          <div className="label mt-1.5 mb-1">Zones · {zones.filter(z => map.unlocked?.[z.id] === true).length}/{zones.length} découvertes</div>
          <div className="space-y-1.5 max-h-60 overflow-y-auto pr-0.5">
            {zones.map(z => {
              const st = map.unlocked?.[z.id] ?? null
              return (
                <div key={z.id}>
                  <div className="text-sm break-words" title={z.name}>{z.name}</div>
                  <div className="grid grid-cols-3 gap-0.5 mt-0.5">
                    {ZONE_STATES.map(([v, l]) => <Btn key={l} className="px-1! py-0.5! text-[11px]!" on={st === v} onClick={() => dispatch({ type: 'setZone', id: z.id, open: v })}>{l}</Btn>)}
                  </div>
                </div>
              )
            })}
          </div>
        </>}
      </div>

      <div>
        <div className="label mb-1">Brouillard de guerre</div>
        <Btn className="w-full" on={map.fog} onClick={() => dispatch({ type: 'updateMap', id: map.id, patch: { fog: !map.fog } })}>{map.fog ? 'Brouillard actif' : 'Brouillard désactivé'}</Btn>
        {map.fog && (
          <>
            <div className="grid grid-cols-2 gap-1 mt-1.5">
              <Btn on={tool.kind === 'fog' && tool.reveal} onClick={() => setTool(fogTool(true))}>Pinceau : révéler</Btn>
              <Btn on={tool.kind === 'fog' && !tool.reveal} onClick={() => setTool(fogTool(false))}>Pinceau : masquer</Btn>
              <Btn onClick={() => dispatch({ type: 'fogAll', reveal: true })}>Tout révéler</Btn>
              <Btn onClick={() => dispatch({ type: 'fogAll', reveal: false })}>Tout masquer</Btn>
            </div>
            <p className="text-xs text-dim mt-1">Pinceau (2D ou 3D) : glissez sur la carte, Maj pour un pinceau 3×3.</p>
          </>
        )}
      </div>
    </div>
  )
}

const ZONE_STATES: [boolean | null, string][] = [[true, 'Ouverte'], [false, 'Fermée'], [null, 'À découvrir']]

function Tresors({ players }: { players: Player[] }) {
  const withSheet = players.filter(p => p.character)
  const [to, setTo] = useState('')
  const [item, setItem] = useState({ name: '', desc: '', slot: '' as Slot | '', model: '' as ItemModelId | '', hp: '', mp: '', qty: 1, dice: '', range: '' })
  const [equip, setEquip] = useState(false)
  const [xp, setXp] = useState(100)
  const target = withSheet.find(p => p.id === to) ?? withSheet[0]
  const modelDef = itemModel(item.model)
  if (!target) return <p className="text-sm text-dim">Aucun joueur n'a encore de fiche.</p>
  return (
    <div className="space-y-3">
      <Field label="Destinataire">
        <select className="input" value={target.id} onChange={e => setTo(e.target.value)}>
          {withSheet.map(p => <option key={p.id} value={p.id}>{p.character!.name} ({p.name})</option>)}
        </select>
      </Field>
      <label className="flex items-center gap-1.5 text-sm"><input type="checkbox" checked={equip} onChange={e => setEquip(e.target.checked)} /> Équiper directement (objets avec emplacement)</label>
      <div className="border border-line p-2">
        <div className="label mb-1">Objets prêts (modèle 3D)</div>
        <div className="flex flex-wrap gap-1">
          {ITEM_PRESETS.map(p => (
            <Btn key={p.name} className="py-0! text-sm" title={`Donner ${p.name}${p.dice ? ` (${p.dice}, portée ${p.range ?? 1})` : ''} à ${target.character!.name}${equip ? ' (équipé)' : ''}`}
              onClick={() => dispatch({ type: 'giveItem', playerId: target.id, item: p, equip })}>{p.name}</Btn>
          ))}
        </div>
      </div>
      <form className="border border-line p-2 grid grid-cols-3 gap-1.5" onSubmit={e => {
        e.preventDefault()
        dispatch({ type: 'giveItem', playerId: target.id, item: { ...item, slot: item.slot || undefined, model: item.model || undefined, dice: item.dice || undefined, range: item.range ? +item.range : undefined }, equip })
        setItem({ ...item, name: '', desc: '' })
      }}>
        <div className="label col-span-3">Objet / butin</div>
        <Field label="Nom" className="col-span-3"><input className="input" required value={item.name} maxLength={60} onChange={e => setItem({ ...item, name: e.target.value })} /></Field>
        <Field label="Description" className="col-span-3"><input className="input" value={item.desc} maxLength={200} onChange={e => setItem({ ...item, desc: e.target.value })} /></Field>
        <Field label="Modèle 3D" className="col-span-3">
          <select className="input" value={item.model} onChange={e => {
            const model = e.target.value as ItemModelId | ''
            const def = itemModel(model)
            setItem({ ...item, model, slot: def?.slot ?? item.slot, name: item.name || (def?.name ?? '') })
          }}>
            <option value="">Aucun</option>
            {(Object.keys(ITEM_MODELS) as ItemModelId[]).map(id => <option key={id} value={id}>{ITEM_MODELS[id].name}</option>)}
          </select>
        </Field>
        <Field label="Emplacement" className="col-span-3">
          <select className="input" value={modelDef?.slot ?? item.slot} disabled={!!modelDef} aria-describedby={modelDef ? 'slot-model-hint' : undefined} onChange={e => setItem({ ...item, slot: e.target.value as Slot | '' })}>
            <option value="">— aucun (objet) —</option>
            {(Object.keys(SLOTS) as Slot[]).map(s => <option key={s} value={s}>{SLOTS[s]}</option>)}
          </select>
        </Field>
        {modelDef && <p id="slot-model-hint" className="text-xs text-dim col-span-3 -mt-1">Emplacement imposé par le modèle 3D ({SLOTS[modelDef.slot]}).</p>}
        <Field label="Quantité"><input type="number" min={1} max={999} className="input" value={item.qty} onChange={e => setItem({ ...item, qty: +e.target.value || 1 })} /></Field>
        <Field label="Rend PV"><input className="input" placeholder="2d4" value={item.hp} onChange={e => setItem({ ...item, hp: e.target.value })} /></Field>
        <Field label="Rend MP"><input className="input" placeholder="10" value={item.mp} onChange={e => setItem({ ...item, mp: e.target.value })} /></Field>
        <Field label="Dés de l'arme" className="col-span-2"><input className="input" list="weapon-dice" placeholder="1d8" value={item.dice} onChange={e => setItem({ ...item, dice: e.target.value })} /></Field>
        <Field label="Portée (cases)"><input type="number" min={1} max={30} className="input" placeholder="1" value={item.range} onChange={e => setItem({ ...item, range: e.target.value })} /></Field>
        <datalist id="weapon-dice">{Object.entries(WEAPON_DICE).map(([name, d]) => <option key={name} value={d}>{name}</option>)}</datalist>
        <button className="btn btn-on col-span-3">Donner à {target.character!.name}</button>
      </form>
      <div className="border border-line p-2 flex gap-1.5 items-end">
        <Field label="XP hors combat" className="flex-1"><input type="number" min={1} className="input" value={xp} onChange={e => setXp(+e.target.value || 0)} /></Field>
        <Btn onClick={() => dispatch({ type: 'giveXp', playerId: target.id, amount: xp })}>Attribuer</Btn>
      </div>
    </div>
  )
}

function Scenario({ state, players }: { state: GameState; players: Player[] }) {
  const [quest, setQuest] = useState(state.quest)
  const [msg, setMsg] = useState('')
  const [to, setTo] = useState('')
  const [step, setStep] = useState('')
  const save = (scenario: GameState['scenario']) => dispatch({ type: 'setScenario', scenario })
  return (
    <div className="space-y-3">
      <div>
        <Field label="Mission en cours (affichée aux joueurs)"><textarea className="input" rows={2} maxLength={300} value={quest} onChange={e => setQuest(e.target.value)} /></Field>
        <Btn className="w-full mt-1" onClick={() => dispatch({ type: 'setQuest', text: quest })}>Diffuser la mission</Btn>
      </div>
      <form className="space-y-1" onSubmit={e => { e.preventDefault(); dispatch({ type: 'message', text: msg, to: to || undefined }); setMsg('') }}>
        <Field label="Message / directive"><textarea className="input" rows={2} required maxLength={500} value={msg} onChange={e => setMsg(e.target.value)} /></Field>
        <div className="flex gap-1.5">
          <select className="input" aria-label="Destinataire" value={to} onChange={e => setTo(e.target.value)}>
            <option value="">Tous les joueurs</option>
            {players.filter(p => p.role !== 'mj').map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <button className="btn btn-on">Envoyer</button>
        </div>
      </form>
      <div>
        <div className="label mb-1">Étapes du scénario (privé MJ)</div>
        <ul className="space-y-1">
          {state.scenario.map(s => (
            <li key={s.id} className="flex gap-1.5 items-start text-sm">
              <input type="checkbox" className="mt-1" checked={s.done} aria-label="Étape terminée" onChange={() => save(state.scenario.map(x => (x.id === s.id ? { ...x, done: !x.done } : x)))} />
              <span className={`flex-1 whitespace-pre-wrap ${s.done ? 'line-through text-dim' : ''}`}>{s.text}</span>
              <button className="text-dim hover:text-hp cursor-pointer" aria-label="Supprimer l'étape" onClick={() => save(state.scenario.filter(x => x.id !== s.id))}>✕</button>
            </li>
          ))}
        </ul>
        <form className="flex gap-1.5 mt-1.5" onSubmit={e => { e.preventDefault(); if (step.trim()) save([...state.scenario, { id: uid(), text: step.trim(), done: false }]); setStep('') }}>
          <input className="input" placeholder="Nouvelle étape, note, rencontre…" maxLength={500} value={step} onChange={e => setStep(e.target.value)} />
          <button className="btn">Ajouter</button>
        </form>
      </div>
    </div>
  )
}

function SessionTab({ state, players, isHost, viewSheet }: { state: GameState; players: Player[]; isHost: boolean; viewSheet: (playerId: string) => void }) {
  return (
    <div className="space-y-3">
      <ul className="space-y-1">
        {players.map(p => (
          <li key={p.id} className="flex items-center gap-2 text-sm">
            <span className={`w-2 h-2 rounded-full ${p.connected ? 'bg-emerald-400' : 'bg-dim'}`} title={p.connected ? 'Connecté' : 'Hors ligne'} />
            <span className="flex-1 truncate">{p.name}{p.id === state.hostId && <span className="text-dim"> · hôte</span>}</span>
            {p.character && <Btn className="py-0!" title={`Voir la fiche de ${p.character.name}`} onClick={() => viewSheet(p.id)}>Fiche</Btn>}
            {!(p.role === 'mj' && players.filter(q => q.role === 'mj').length < 2) && // le dernier MJ ne peut pas se retirer
              <Btn className="py-0!" onClick={() => dispatch({ type: 'setRole', playerId: p.id, role: p.role === 'mj' ? 'joueur' : 'mj' })}>{p.role === 'mj' ? 'MJ → Joueur' : 'Nommer MJ'}</Btn>}
          </li>
        ))}
      </ul>
      {isHost
        ? <Btn className="w-full" onClick={() => download(`partie-${state.code}.json`, currentSave())}>Exporter la sauvegarde (.json)</Btn>
        : <p className="text-xs text-dim">La partie est sauvegardée automatiquement chez l'hôte ; lui seul peut l'exporter.</p>}
    </div>
  )
}

const TOOL_LABEL: Record<Tool['kind'], string> = {
  move: 'Déplacement', fog: 'Pinceau brouillard', light: 'Torche', monster: 'Placer un monstre',
  prop: 'Pinceau décor', tile: 'Pinceau sol', object: 'Poser un objet', objectErase: 'Gomme objet',
}

export function GmPanel({ state, isHost, selected, tool, setTool, viewSheet, openInit }: { state: GameState; isHost: boolean; selected: string | null; tool: Tool; setTool: (t: Tool) => void; viewSheet: (playerId: string) => void; openInit: () => void }) {
  const [tab, setTab] = useState<Tab>('combat')
  const players = Object.values(state.players)
  // R : quart de tour de l'objet en main (pas pendant une saisie, ni Ctrl+R)
  useEffect(() => {
    if (tool.kind !== 'object') return
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'r' || e.ctrlKey || e.metaKey || e.altKey) return
      const el = e.target as HTMLElement
      if (el.closest('input, textarea, select, [contenteditable="true"]')) return
      setTool(rotated(tool))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [tool, setTool])
  const tabs: [Tab, string][] = [['combat', 'Combat'], ['carte', 'Carte'], ['tresors', 'Trésors'], ['scenario', 'Scénario'], ['session', 'Session']]
  // changer d'onglet quitte l'outil carte : son bouton ne serait plus visible pour le désactiver
  const openTab = (id: Tab) => { setTab(id); setTool({ kind: 'move' }) }
  return (
    <Win title="Maître du Jeu" className="w-72 flex flex-col min-h-0 max-h-full">
      <div className="grid grid-cols-5 gap-px p-1.5 pb-0" role="tablist">
        {tabs.map(([id, label]) => <Btn key={id} role="tab" aria-selected={tab === id} on={tab === id} className="px-0! text-[11px]!" onClick={() => openTab(id)}>{label}</Btn>)}
      </div>
      {tool.kind !== 'move' && (
        <div className="mx-1.5 mt-1.5 flex items-center gap-2 border border-accent bg-accent/10 px-2 py-1 text-xs" role="status">
          <span className="flex-1 min-w-0 truncate">Outil : <b className="text-accent">{TOOL_LABEL[tool.kind]}</b> · <kbd className="font-mono">Échap</kbd> pour quitter</span>
          <button type="button" className="text-dim hover:text-accent cursor-pointer" aria-label="Quitter l'outil" onClick={() => setTool({ kind: 'move' })}>✕</button>
        </div>
      )}
      <div className="overflow-y-auto p-2">
        {tab === 'combat' && <Combat state={state} selected={selected} tool={tool} setTool={setTool} openInit={openInit} />}
        {tab === 'carte' && <Carte state={state} tool={tool} setTool={setTool} />}
        {tab === 'tresors' && <Tresors players={players} />}
        {tab === 'scenario' && <Scenario state={state} players={players} />}
        {tab === 'session' && <SessionTab state={state} players={players} isHost={isHost} viewSheet={viewSheet} />}
      </div>
    </Win>
  )
}
