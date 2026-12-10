import { useEffect, useState } from 'react'
import { useSnapshot } from 'valtio'

import state from '../store'
import { account, closeDialog, flash, openFor, setWorkspace, loadWorkspaces } from '../store/account'
import { openDesign } from '../store/cloud'
import * as api from '../config/api'
import { Products } from '../config/products'
import Button from './Button'
import Dialog from './Dialog'
import Icon from './Icon'

const edited = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
const TABS = [
  ['active', 'My designs'],
  ['templates', 'Templates'],
  ['trash', 'Trash'],
]

// The signed-in user's designs in one workspace: open, copy, share, keep
// history and comments, and move to or restore from the trash.
const DesignsDialog = () => {
  const snap = useSnapshot(account)
  const open = snap.dialog === 'designs'
  const workspace = snap.workspaces.find((w) => w.id === snap.workspaceId)
  const canEdit = workspace?.role === 'owner' || workspace?.role === 'editor'
  const [view, setView] = useState('active')
  const [designs, setDesigns] = useState(null)
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const refresh = () => setReload((n) => n + 1)
  const tabs = TABS.filter(([id]) => id !== 'trash' || canEdit)
  const activeView = tabs.some(([id]) => id === view) ? view : 'active'

  useEffect(() => {
    if (!open || !snap.workspaceId) return
    let cancelled = false
    setDesigns(null)
    setError('')
    api
      .listDesigns({ view: activeView, workspace: snap.workspaceId })
      .then((data) => !cancelled && setDesigns(data.designs))
      .catch((err) => !cancelled && setError(err.message))
    return () => {
      cancelled = true
    }
  }, [open, activeView, snap.workspaceId, reload])

  // Runs one action on a design, then refreshes the list.
  const act = async (design, action) => {
    setBusy(design.id)
    setError('')
    try {
      return await action()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(null)
    }
  }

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

  const moveToTrash = (design) =>
    act(design, async () => {
      await api.deleteDesign(design.id)
      if (state.cloud[design.product]?.id === design.id) delete state.cloud[design.product]
      flash(`“${design.name}” moved to the trash. Restore it from Trash.`)
      refresh()
    })

  const restore = (design) =>
    act(design, async () => {
      await api.restoreDesign(design.id)
      flash(`Restored “${design.name}”.`)
      refresh()
    })

  const deleteForGood = (design) => {
    if (!window.confirm(`Delete “${design.name}” for good? This can’t be undone.`)) return
    return act(design, async () => {
      await api.deleteForever(design.id)
      flash(`“${design.name}” is gone.`)
      refresh()
    })
  }

  const duplicate = (design) =>
    act(design, async () => {
      const { design: copy } = await api.duplicateDesign(design.id, snap.workspaceId)
      flash(`Made a copy: “${copy.name}”.`)
      refresh()
    })

  const toggleTemplate = (design) =>
    act(design, async () => {
      await api.updateDesign(design.id, { isTemplate: !design.isTemplate })
      flash(design.isTemplate ? `“${design.name}” is no longer a template.` : `“${design.name}” is now a template. Copy it from Templates.`)
      refresh()
    })

  const newWorkspace = async () => {
    const name = window.prompt('Name the new workspace, for example your club or team')?.trim()
    if (!name) return
    try {
      const { workspace: created } = await api.createWorkspace(name)
      await loadWorkspaces()
      await setWorkspace(created.id)
      flash(`Created “${created.name}”. Invite people from Members.`)
    } catch (err) {
      setError(err.message)
    }
  }

  const changeWorkspace = async (id) => {
    setError('')
    try {
      await setWorkspace(id)
    } catch (err) {
      setError(err.message)
    }
  }

  const sharedHint = (design) => {
    if (!design.shareExpiresAt) return 'Shared by link.'
    const ends = new Date(design.shareExpiresAt)
    return ends > new Date() ? `Shared by link until ${edited.format(ends)}.` : 'Its share link has ended.'
  }

  return (
    <Dialog open={open} onClose={closeDialog} title="My designs" wide>
      <div className="workspace-bar">
        <label className="workspace-picker">
          <span className="sr-only">Workspace</span>
          <select className="input" value={snap.workspaceId ?? ''} onChange={(e) => changeWorkspace(e.target.value)}>
            {snap.workspaces.map((w) => (
              <option key={w.id} value={w.id}>
                {w.personal ? 'Personal' : w.name}
              </option>
            ))}
          </select>
        </label>
        <div className="workspace-actions">
          {workspace && !workspace.personal && (
            <Button variant="secondary" size="small" icon="user" onClick={() => openFor('members', workspace)}>
              Members
            </Button>
          )}
          <Button variant="secondary" size="small" icon="palette" onClick={() => openFor('kits', workspace)} disabled={!workspace}>
            Brand kits
          </Button>
          <Button variant="ghost" size="small" icon="plus" onClick={newWorkspace}>
            New workspace
          </Button>
        </div>
      </div>

      {workspace && !canEdit && (
        <p className="field-hint">You can look at designs here and comment on them. Ask an editor to change them.</p>
      )}

      <div className="tabs tabs-compact" role="tablist" aria-label="Designs">
        {tabs.map(([id, label]) => (
          <button key={id} type="button" role="tab" className="tab" aria-selected={activeView === id} onClick={() => setView(id)}>
            {label}
          </button>
        ))}
      </div>

      {error && (
        <p className="notice notice-error" role="alert">
          {error}
        </p>
      )}
      {!designs && !error && <p className="status-line">Loading designs…</p>}
      {designs?.length === 0 && (
        <p className="empty-state">
          {activeView === 'templates' && 'No templates yet. Choose Use as template on a design to add one.'}
          {activeView === 'trash' && 'The trash is empty. Deleted designs stay here for 30 days.'}
          {activeView === 'active' && 'No designs here yet. In the designer, choose Save to keep one here.'}
        </p>
      )}

      {designs?.length > 0 && (
        <ul className="design-grid">
          {designs.map((d) => (
            <li key={d.id} className="design-card">
              <button type="button" className="design-thumb" disabled={!!busy || !!d.deletedAt} onClick={() => openOne(d)} aria-label={`Open ${d.name}`}>
                {d.thumbnail ? <img src={d.thumbnail} alt="" /> : <Icon name={Products[d.product]?.icon ?? 'shirt'} size={40} />}
              </button>
              <div className="design-info">
                <span className="design-name">{d.name}</span>
                <span className="layer-sub">
                  {Products[d.product]?.label}
                  {d.deletedAt
                    ? `, deleted ${edited.format(new Date(d.deletedAt))}`
                    : `, edited ${edited.format(new Date(d.updatedAt))}`}
                  {d.isTemplate && ' · template'}
                </span>
                {d.shareId && !d.deletedAt && <span className="design-shared">{sharedHint(d)}</span>}

                {d.deletedAt ? (
                  <div className="design-actions">
                    <Button variant="secondary" size="small" icon="undo" loading={busy === d.id} disabled={!!busy} onClick={() => restore(d)}>
                      Restore
                    </Button>
                    <Button variant="ghost" size="small" icon="trash" className="text-danger" aria-label={`Delete ${d.name} for good`} title="Delete for good" disabled={!!busy} onClick={() => deleteForGood(d)} />
                  </div>
                ) : (
                  <div className="design-actions">
                    <Button variant="secondary" size="small" block loading={busy === d.id} disabled={!!busy} onClick={() => openOne(d)}>
                      Open
                    </Button>
                    <span className="design-tools">
                      <Button variant="ghost" size="small" icon="copy" aria-label={`Make a copy of ${d.name}`} title="Make a copy" disabled={!!busy} onClick={() => duplicate(d)} />
                      <Button variant="ghost" size="small" icon="history" aria-label={`History of ${d.name}`} title="History" disabled={!!busy} onClick={() => openFor('history', d)} />
                      <Button variant="ghost" size="small" icon="comment" aria-label={`Comments on ${d.name}`} title="Comments" disabled={!!busy} onClick={() => openFor('comments', d)} />
                      {canEdit && (
                        <>
                          <Button
                            variant="ghost"
                            size="small"
                            icon="grid"
                            aria-label={`${d.isTemplate ? 'Stop using' : 'Use'} ${d.name} as a template`}
                            title={d.isTemplate ? 'Stop being a template' : 'Use as template'}
                            disabled={!!busy}
                            onClick={() => toggleTemplate(d)}
                          />
                          <Button
                            variant="ghost"
                            size="small"
                            icon="link"
                            aria-label={`${d.shareId ? 'Manage the share link for' : 'Share'} ${d.name}`}
                            title="Share by link"
                            disabled={!!busy}
                            onClick={() => openFor('share', d)}
                          />
                          <Button variant="ghost" size="small" icon="trash" aria-label={`Move ${d.name} to the trash`} title="Move to trash" disabled={!!busy} onClick={() => moveToTrash(d)} />
                        </>
                      )}
                    </span>
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  )
}

export default DesignsDialog
