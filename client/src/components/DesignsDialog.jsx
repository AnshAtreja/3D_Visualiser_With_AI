import { useEffect, useState } from 'react'
import { useSnapshot } from 'valtio'

import state from '../store'
import { account, closeDialog, flash } from '../store/account'
import { openDesign } from '../store/cloud'
import { deleteDesign, listDesigns } from '../config/api'
import { Products } from '../config/products'
import Button from './Button'
import Dialog from './Dialog'
import Icon from './Icon'

const edited = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

// The signed-in user's saved designs: open one or delete it.
const DesignsDialog = () => {
  const snap = useSnapshot(account)
  const open = snap.dialog === 'designs'
  const [designs, setDesigns] = useState(null)
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    let cancelled = false
    setDesigns(null)
    setError('')
    listDesigns()
      .then((data) => !cancelled && setDesigns(data.designs))
      .catch((err) => !cancelled && setError(err.message))
    return () => {
      cancelled = true
    }
  }, [open])

  const openOne = async (design) => {
    setBusy(design.id)
    try {
      await openDesign(design.id)
      closeDialog()
      flash(`Opened “${design.name}”. Undo brings back what was there before.`)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(null)
    }
  }

  const remove = async (design) => {
    if (!window.confirm(`Delete “${design.name}” from your account? This can’t be undone.`)) return
    setBusy(design.id)
    try {
      await deleteDesign(design.id)
      setDesigns((list) => list.filter((d) => d.id !== design.id))
      if (state.cloud[design.product]?.id === design.id) delete state.cloud[design.product]
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(null)
    }
  }

  return (
    <Dialog open={open} onClose={closeDialog} title="My designs" wide>
      {error && (
        <p className="notice notice-error" role="alert">
          {error}
        </p>
      )}
      {!designs && !error && <p className="status-line">Loading your designs…</p>}
      {designs?.length === 0 && (
        <p className="empty-state">No saved designs yet. In the designer, choose Save to keep a design in your account.</p>
      )}
      {designs?.length > 0 && (
        <ul className="design-grid">
          {designs.map((d) => (
            <li key={d.id} className="design-card">
              <button type="button" className="design-thumb" disabled={!!busy} onClick={() => openOne(d)} aria-label={`Open ${d.name}`}>
                {d.thumbnail ? <img src={d.thumbnail} alt="" /> : <Icon name={Products[d.product]?.icon ?? 'shirt'} size={40} />}
              </button>
              <div className="design-info">
                <span className="design-name">{d.name}</span>
                <span className="layer-sub">
                  {Products[d.product]?.label}, edited {edited.format(new Date(d.updatedAt))}
                </span>
                <div className="design-actions">
                  <Button variant="secondary" loading={busy === d.id} disabled={!!busy} onClick={() => openOne(d)}>
                    Open
                  </Button>
                  <Button variant="ghost" icon="trash" aria-label={`Delete ${d.name}`} disabled={!!busy} onClick={() => remove(d)} />
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  )
}

export default DesignsDialog
