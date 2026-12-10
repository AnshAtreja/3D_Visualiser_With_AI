import { useEffect, useState } from 'react'
import { useSnapshot } from 'valtio'

import { account, backToDesigns, closeDialog, currentWorkspace, flash } from '../store/account'
import * as api from '../config/api'
import Button from './Button'
import Dialog from './Dialog'
import Icon from './Icon'

const when = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

// Earlier saves of one design, newest first. Restoring one keeps the current
// save in the history, so a restore can be undone the same way.
const HistoryDialog = () => {
  const snap = useSnapshot(account)
  const design = snap.target
  const open = snap.dialog === 'history' && Boolean(design)
  const workspace = currentWorkspace()
  const canEdit = workspace?.role === 'owner' || workspace?.role === 'editor'
  const [versions, setVersions] = useState(null)
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    let cancelled = false
    setVersions(null)
    setError('')
    api
      .listVersions(design.id)
      .then((data) => !cancelled && setVersions(data.versions))
      .catch((err) => !cancelled && setError(err.message))
    return () => {
      cancelled = true
    }
  }, [open, design])

  const restore = async (version) => {
    setBusy(version.id)
    setError('')
    try {
      await api.restoreVersion(design.id, version.id)
      flash(`Went back to “${version.name}”. The save before this one is in the history.`)
      backToDesigns()
    } catch (err) {
      setError(err.message)
      setBusy(null)
    }
  }

  return (
    <Dialog open={open} onClose={closeDialog} onBack={backToDesigns} title="History">
      <p className="dialog-lede">{design?.name}</p>
      {error && (
        <p className="notice notice-error" role="alert">
          {error}
        </p>
      )}
      {!versions && !error && <p className="status-line">Loading history…</p>}
      {versions?.length === 0 && <p className="empty-state">No earlier saves yet. Each time you save changes, the previous version is kept here.</p>}
      {versions?.length > 0 && (
        <ul className="version-list">
          {versions.map((v) => (
            <li key={v.id} className="version-row">
              <span className="version-thumb">{v.thumbnail ? <img src={v.thumbnail} alt="" /> : <Icon name="shirt" size={24} />}</span>
              <span className="row-text">
                <span className="design-name">{v.name}</span>
                <span className="layer-sub">Saved {when.format(new Date(v.createdAt))}</span>
              </span>
              {canEdit && (
                <Button variant="secondary" size="small" icon="undo" loading={busy === v.id} disabled={!!busy} onClick={() => restore(v)}>
                  Restore
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  )
}

export default HistoryDialog
