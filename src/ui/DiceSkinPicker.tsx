import { useState } from 'react'
import { DICE_SKINS, type DiceSkin } from '../game/types'
import { dispatch } from '../net/session'
import { DicePreview } from './Dice3D'
import { SKIN_SWATCH } from './dice'

/** Choix du skin de dés de la personne : 9 pastilles, un seul aperçu 3D (skin survolé, sinon l'actuel). */
export function DiceSkinPicker({ skin }: { skin: DiceSkin }) {
  const [hover, setHover] = useState<DiceSkin | null>(null)
  const shown = hover ?? skin
  return (
    <div className="flex gap-2 items-center">
      <div className="shrink-0 w-[120px] text-center">
        <div className="w-[120px] h-[120px] grid place-items-center border border-line bg-black/30">
          <DicePreview skin={shown} />
        </div>
        <div className="label mt-1 truncate" aria-live="polite">{DICE_SKINS[shown]}</div>
      </div>
      <div className="grid grid-cols-3 gap-1.5 flex-1" role="group" aria-label="Skin des dés" onMouseLeave={() => setHover(null)}>
        {(Object.keys(DICE_SKINS) as DiceSkin[]).map(s => (
          <button key={s} type="button" aria-pressed={s === skin} aria-label={DICE_SKINS[s]} title={DICE_SKINS[s]}
            onMouseEnter={() => setHover(s)} onFocus={() => setHover(s)} onBlur={() => setHover(null)}
            onClick={() => s !== skin && dispatch({ type: 'setDiceSkin', skin: s })}
            className={`w-9 h-9 justify-self-center rounded-full border-2 cursor-pointer transition-all focus-visible:outline-1 focus-visible:outline-accent ${s === skin ? 'border-accent shadow-[0_0_10px_var(--accent)]' : 'border-line hover:border-dim'}`}
            style={{ background: SKIN_SWATCH[s] }} />
        ))}
      </div>
    </div>
  )
}
