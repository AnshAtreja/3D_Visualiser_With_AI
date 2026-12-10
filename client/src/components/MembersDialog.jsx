import { useEffect, useState } from 'react'
import { useSnapshot } from 'valtio'

import { account, backToDesigns, closeDialog, flash, loadWorkspaces, setWorkspace } from '../store/account'
import * as api from '../config/api'
import Button from './Button'
import Dialog from './Dialog'

const ROLES = [
  ['editor', 'Editor: can change designs'],
  ['viewer', 'Viewer: can look and comment'],
  ['owner', 'Owner: can manage members'],
]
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
    <Dialog open={open} onClose={backToDesigns} title={`Members of “${target?.name ?? ''}”`}>
      {error && (
        <p className="notice notice-error" role="alert">
          {error}
        </p>
      )}
      {!members && !error && <p className="status-line">Loading members…</p>}
      {members?.length > 0 && (
        <ul className="member-list">
          {members.map((m) => (
            <li key={m.userId} className="member-row">
              <span className="design-info">
                <span className="design-name">{m.name}</span>
                <span className="layer-sub">{m.email}</span>
              </span>
              {isOwner && !(m.role === 'owner' && ownerCount === 1) ? (
                <select className="input" aria-label={`Role of ${m.name}`} value={m.role} disabled={busy} onChange={(e) => changeRole(m, e.target.value)}>
                  {ROLES.map(([value, label]) => (
                    <option key={value} value={value}>
                      {label.split(':')[0]}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="layer-sub">{ROLE_NAME[m.role]}</span>
              )}
              {(isOwner || m.userId === account.user?.id) && !(m.role === 'owner' && ownerCount === 1) && (
                <Button variant="ghost" disabled={busy} onClick={() => remove(m)}>
                  {m.userId === account.user?.id ? 'Leave' : 'Remove'}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}

      {isOwner && (
        <>
          <form className="invite-form" onSubmit={invite}>
            <label className="workspace-picker">
              <span className="field-label">Invite by email</span>
              <input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" />
            </label>
            <label className="workspace-picker">
              <span className="field-label">Role</span>
              <select className="input" value={role} onChange={(e) => setRole(e.target.value)}>
                {ROLES.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <Button type="submit" variant="primary" loading={busy} disabled={busy || !email.trim()}>
              Add member
            </Button>
          </form>
          <p className="field-hint">The person needs an Inkspin account with this email. Ask them to sign up first if they don’t have one.</p>

          <form className="invite-form" onSubmit={rename}>
            <label className="workspace-picker">
              <span className="field-label">Workspace name</span>
              <input className="input" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
            </label>
            <Button type="submit" variant="secondary" disabled={busy || !name.trim() || name.trim() === target?.name}>
              Save name
            </Button>
          </form>

          <div className="dialog-footer">
            <Button variant="ghost" icon="trash" disabled={busy} onClick={destroy}>
              Delete workspace
            </Button>
          </div>
        </>
      )}
    </Dialog>
  )
}

export default MembersDialog
