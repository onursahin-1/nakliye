import { useEffect, useRef, type ReactNode } from 'react'

type Props = { title: string; tone?: 'danger'; onClose: () => void; children: ReactNode }

/**
 * Basit modal pencere: arka plan karartılır, Escape kapatır, açılınca ilk alan odaklanır.
 * Tarayıcının <dialog> öğesi testlerde (jsdom) tam desteklenmediği için kendi yapımız.
 */
export function Modal({ title, tone, onClose, children }: Props) {
  const panel = useRef<HTMLDivElement>(null)

  useEffect(() => {
    panel.current?.querySelector<HTMLElement>('input, textarea, button')?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="modal-backdrop">
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={tone === 'danger' ? 'modal modal-danger' : 'modal'}
      >
        <h2>{title}</h2>
        {children}
      </div>
    </div>
  )
}
