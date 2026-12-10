import { useEffect, useState } from 'react'
import { useSnapshot } from 'valtio'

import { account, changePassword, closeDialog, deleteAccount, flash } from '../store/account'
import Button from './Button'
import Dialog from './Dialog'

const empty = { currentPassword: '', newPassword: '', deletePassword: '' }

// Change the password, or delete the account and its saved designs.
const AccountDialog = () => {
  const snap = useSnapshot(account)
  const open = snap.dialog === 'settings'
  const [form, setForm] = useState(empty)
  const [busy, setBusy] = useState(null) // 'password' | 'delete' | null
  const [error, setError] = useState({})

  useEffect(() => {
    if (open) {
      setForm(empty)
      setError({})
    }
  }, [open])

  const field = (key) => ({ value: form[key], onChange: (e) => setForm((f) => ({ ...f, [key]: e.target.value })) })

  const run = (kind, fn) => async (e) => {
    e.preventDefault()
    setBusy(kind)
    setError({})
    try {
      await fn()
    } catch (err) {
      setError({ [kind]: err.message })
    } finally {
      setBusy(null)
    }
  }

  const savePassword = run('password', async () => {
    await changePassword({ currentPassword: form.currentPassword, newPassword: form.newPassword })
    setForm(empty)
    flash('Password changed. Use the new one next time you sign in.')
  })

  const removeAccount = run('delete', async () => {
    if (!window.confirm('Delete your account and all its saved designs? This can’t be undone.')) return
    await deleteAccount(form.deletePassword)
  })

  return (
    <Dialog open={open} onClose={closeDialog} title="Account settings">
      {snap.user && (
        <p className="dialog-lede">
          Signed in as {snap.user.name} ({snap.user.email}).
        </p>
      )}
      <form className="form" onSubmit={savePassword}>
        <h3 className="form-title">Change password</h3>
        <label className="form-field">
          <span className="field-label">Current password</span>
          <input className="input" type="password" autoComplete="current-password" required {...field('currentPassword')} />
        </label>
        <label className="form-field">
          <span className="field-label">New password</span>
          <input className="input" type="password" autoComplete="new-password" required minLength={8} {...field('newPassword')} />
          <span className="field-hint">At least 8 characters.</span>
        </label>
        {error.password && (
          <p className="notice notice-error" role="alert">
            {error.password}
          </p>
        )}
        <Button type="submit" variant="primary" loading={busy === 'password'} disabled={!!busy}>
          Change password
        </Button>
      </form>
      <form className="form form-danger" onSubmit={removeAccount}>
        <h3 className="form-title">Delete account</h3>
        <p className="field-hint">This deletes your account and every design saved in it, and turns off their share links.</p>
        <label className="form-field">
          <span className="field-label">Password</span>
          <input className="input" type="password" autoComplete="current-password" required {...field('deletePassword')} />
        </label>
        {error.delete && (
          <p className="notice notice-error" role="alert">
            {error.delete}
          </p>
        )}
        <Button type="submit" variant="secondary" className="btn-danger" loading={busy === 'delete'} disabled={!!busy}>
          Delete account
        </Button>
      </form>
    </Dialog>
  )
}

export default AccountDialog
