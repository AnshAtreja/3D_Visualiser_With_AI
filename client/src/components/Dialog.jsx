import { useEffect, useId, useRef } from 'react'

import Button from './Button'

// A modal built on <dialog>: focus stays inside, Escape and a click
// outside close it.
const Dialog = ({ open, onClose, onBack, title, wide = false, children }) => {
  const ref = useRef(null)
  const titleId = useId()

  useEffect(() => {
    const el = ref.current
    if (open && !el.open) el.showModal()
    if (!open && el.open) el.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      className={`dialog${wide ? ' dialog-wide' : ''}`}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      {open && (
        <div className="dialog-body">
          <header className="dialog-head">
            {onBack && <Button variant="ghost" icon="back" className="dialog-back" aria-label="Back to My designs" onClick={onBack} />}
            <h2 id={titleId}>{title}</h2>
            <Button variant="ghost" icon="close" aria-label="Close" onClick={onClose} />
          </header>
          {children}
        </div>
      )}
    </dialog>
  )
}

export default Dialog
