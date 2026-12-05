import { useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { addModel } from '../net/session'

export const Win = ({ title, right, children, className = '' }: { title?: ReactNode; right?: ReactNode; children: ReactNode; className?: string }) => (
  <section className={`sys ${className}`}>
    {title && <header className="sys-title"><span>{title}</span>{right}</header>}
    {children}
  </section>
)

export const Btn = ({ on, danger, className = '', ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { on?: boolean; danger?: boolean }) => (
  <button type="button" {...p} className={`btn ${on ? 'btn-on' : ''} ${danger ? 'btn-danger' : ''} ${className}`} />
)

export const Bar = ({ value, max, color, label, slim }: { value: number; max: number; color: string; label?: string; slim?: boolean }) => (
  <div role="meter" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={max}>
    {label && !slim && (
      <div className="flex justify-between items-baseline leading-none mb-0.5">
        <span className="label" style={{ color }}>{label}</span>
        <span className="font-mono text-sm">{value}<span className="text-dim"> / {max}</span></span>
      </div>
    )}
    <div className={`${slim ? 'h-1' : 'h-2.5'} bg-black/50 border border-line`}>
      <div className="h-full transition-[width] duration-300" style={{ width: `${max > 0 ? Math.min(100, (value / max) * 100) : 0}%`, background: color }} />
    </div>
  </div>
)

export const Modal = ({ title, onClose, children, wide }: { title: ReactNode; onClose?: () => void; children: ReactNode; wide?: boolean }) => (
  <div className="fixed inset-0 z-40 grid place-items-center bg-black/70 p-4" onMouseDown={e => e.target === e.currentTarget && onClose?.()}>
    <div role="dialog" aria-modal="true" className={`sys w-full ${wide ? 'max-w-5xl' : 'max-w-xl'} max-h-[90vh] flex flex-col`}>
      <header className="sys-title"><span>{title}</span>{onClose && <button className="text-dim hover:text-accent cursor-pointer" onClick={onClose} aria-label="Fermer">✕</button>}</header>
      <div className="overflow-y-auto p-4">{children}</div>
    </div>
  </div>
)

/** Lit un fichier choisi par l'utilisateur. */
export const readFile = (file: File, as: 'text' | 'dataURL') => new Promise<string>((resolve, reject) => {
  const r = new FileReader()
  r.onload = () => resolve(r.result as string)
  r.onerror = () => reject(r.error)
  if (as === 'text') r.readAsText(file); else r.readAsDataURL(file)
})

export function download(name: string, data: unknown) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }))
  a.download = name
  a.click()
  URL.revokeObjectURL(a.href)
}

/** Import / retrait d'une figurine 3D .glb ; `onChange` reçoit l'id d'asset ou null. */
export function ModelField({ label, model, onChange }: { label: string; model?: string; onChange: (model: string | null) => void }) {
  const [error, setError] = useState('')
  return (
    <div>
      <div className="flex gap-1.5 items-center">
        <label className="btn flex-1">
          {model ? 'Remplacer la figurine' : label}
          <input type="file" accept=".glb,model/gltf-binary" className="sr-only" onChange={async e => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (!file) return
            try { onChange(await addModel(file)); setError('') } catch (err) { setError((err as Error).message || 'Figurine illisible') }
          }} />
        </label>
        {model && <Btn danger onClick={() => onChange(null)}>Retirer la figurine</Btn>}
      </div>
      {model && <p className="text-xs text-emerald-400 mt-0.5">Figurine chargée (visible en vue 3D seulement).</p>}
      {error && <p role="alert" className="text-hp text-sm mt-1">{error}</p>}
    </div>
  )
}
