import { useEffect, useState } from 'react'
import { useSnapshot } from 'valtio'

import { account, backToDesigns, closeDialog, flash, loadWorkspaces, setWorkspace } from '../store/account'
import * as api from '../config/api'
import Button from './Button'
import Dialog from './Dialog'

const ROLES = [
  ['editor', 'Editor'],
  ['viewer', 'Viewer'],
  ['owner', 'Owner'],
]
const ROLE_HINT = {
  editor: 'Editors can change and share designs.',
  viewer: 'Viewers can look and comment.',
  owner: 'Owners can also manage members.',
}
const ROLE_NAME = { owner: 'Owner', editor: 'Editor', viewer: 'Viewer' }

// A shared workspace's members. Owners invite by email (the person needs an
// account), change roles and remove people; anyone can leave.
const MembersDialog = () => {
  const snap = useSnapshot(account)
  const target = snap.target
  const open = snap.dialog === 'members' && Boolean(target)
  const mine = snap.workspaces.find((w) => w.id === target?.id)
  const isOwner = mine?.role === 'owner'
  const [members, setMembers] = useState(null)
  const [email, setEmail] = useState('')
  const [role, setRole] = useState('editor')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    let cancelled = false
    setMembers(null)
    setError('')
    setName(target.name)
    api
      .listMembers(target.id)
      .then((data) => !cancelled && setMembers(data.members))
      .catch((err) => !cancelled && setError(err.message))
    return () => {
      cancelled = true
    }
  }, [open, target])

  const run = async (action) => {
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const invite = (event) => {
    event.preventDefault()
    return run(async () => {
      const result = await api.addMember(target.id, { email, role })
      setMembers(result.members)
      setEmail('')
      flash(`Added ${email}. They can see this workspace the next time they open Inkspin.`)
    })
  }

  const changeRole = (member, next) =>
    run(async () => {
      const result = await api.changeRole(target.id, member.userId, next)
      setMembers(result.members)
    })

  const remove = (member) => {
    const leaving = member.userId === account.user?.id
    if (!window.confirm(leaving ? `Leave “${target.name}”?` : `Remove ${member.name} from “${target.name}”?`)) return
    return run(async () => {
      await api.removeMember(target.id, member.userId)
      if (leaving) {
        await loadWorkspaces()
        if (account.workspaceId === target.id) await setWorkspace(account.workspaces.find((w) => w.personal)?.id ?? null)
        flash(`You left “${target.name}”.`)
        closeDialog()
      } else {
        setMembers((list) => list.filter((m) => m.userId !== member.userId))
      }
    })
  }

  const rename = (event) => {
    event.preventDefault()
    return run(async () => {
      await api.renameWorkspace(target.id, name)
      await loadWorkspaces()
      flash(`Renamed the workspace to “${name.trim()}”.`)
    })
  }

  const destroy = () => {
    if (!window.confirm(`Delete “${target.name}” and all its designs, brand kits and comments? This can’t be undone.`)) return
    return run(async () => {
      await api.deleteWorkspace(target.id)
      await loadWorkspaces()
      await setWorkspace(account.workspaces.find((w) => w.personal)?.id ?? null)
      flash(`Deleted “${target.name}”.`)
      closeDialog()
    })
  }

  const ownerCount = members?.filter((m) => m.role === 'owner').length ?? 0

  return (
    <Dialog open={open} onClose={closeDialog} onBack={backToDesigns} title="Members">
      <p className="dialog-lede">{mine?.name ?? target?.name}</p>
      {error && (
        <p className="notice notice-error" role="alert">
          {error}
        </p>
      )}

      {isOwner && (
        <form className="kit-field" onSubmit={invite}>
          <span className="field-label">Invite by email</span>
          <div className="invite-row">
            <input className="input" type="email" required aria-label="Email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" />
            <select className="input role-select" aria-label="Role" value={role} onChange={(e) => setRole(e.target.value)}>
              {ROLES.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <Button type="submit" variant="primary" loading={busy} disabled={busy || !email.trim()}>
              Invite
            </Button>
          </div>
          <span className="field-hint">{ROLE_HINT[role]} They need an Inkspin account with this email.</span>
        </form>
      )}

      {!members && !error && <p className="status-line">Loading members…</p>}
      {members?.length > 0 && (
        <ul className="member-list">
          {members.map((m) => {
            const lastOwner = m.role === 'owner' && ownerCount === 1
            const self = m.userId === account.user?.id
            return (
              <li key={m.userId} className="member-row">
                <span className="initial" aria-hidden="true">
                  {m.name.trim().charAt(0).toUpperCase()}
                </span>
                <span className="row-text">
                  <span className="design-name">{self ? `${m.name} (you)` : m.name}</span>
                  <span className="field-hint truncate">{m.email}</span>
                </span>
                {isOwner && !lastOwner ? (
                  <select className="input role-select" aria-label={`Role of ${m.name}`} value={m.role} disabled={busy} onChange={(e) => changeRole(m, e.target.value)}>
                    {ROLES.map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="role-text">{ROLE_NAME[m.role]}</span>
                )}
                {(isOwner || self) &&
                  !lastOwner &&
                  (self ? (
                    <Button variant="ghost" size="small" disabled={busy} onClick={() => remove(m)}>
                      Leave
                    </Button>
                  ) : (
                    <Button variant="ghost" size="small" icon="close" aria-label={`Remove ${m.name}`} title="Remove" disabled={busy} onClick={() => remove(m)} />
                  ))}
              </li>
            )
          })}
        </ul>
      )}

      {isOwner && (
        <div className="workspace-settings">
          <form className="kit-field" onSubmit={rename}>
            <label className="field-label" htmlFor="workspace-name">
              Workspace name
            </label>
            <div className="share-link-row">
              <input id="workspace-name" className="input" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
              <Button type="submit" variant="secondary" disabled={busy || !name.trim() || name.trim() === mine?.name}>
                Rename
              </Button>
            </div>
          </form>
          <button type="button" className="link-button text-danger" disabled={busy} onClick={destroy}>
            Delete this workspace
          </button>
        </div>
      )}
    </Dialog>
  )
}

export default MembersDialog
