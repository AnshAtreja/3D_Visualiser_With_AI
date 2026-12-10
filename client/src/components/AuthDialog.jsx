import { useEffect, useState } from 'react'
import { useSnapshot } from 'valtio'

import { account, closeDialog, openDialog, signIn, signUp } from '../store/account'
import Button from './Button'
import Dialog from './Dialog'

const AuthDialog = () => {
  const snap = useSnapshot(account)
  const open = snap.dialog === 'signin' || snap.dialog === 'signup'
  const creating = snap.dialog === 'signup'
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => setError(''), [snap.dialog])

  const field = (key) => ({ value: form[key], onChange: (e) => setForm((f) => ({ ...f, [key]: e.target.value })) })

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await (creating ? signUp(form) : signIn(form))
      setForm((f) => ({ ...f, password: '' }))
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onClose={closeDialog} title={creating ? 'Create your account' : 'Sign in'}>
      <p className="dialog-lede">{snap.reason || 'Save designs to your account and open them again on any device.'}</p>
      <form className="form" onSubmit={submit}>
        {creating && (
          <label className="form-field">
            <span className="field-label">Name</span>
            <input className="input" autoComplete="name" required maxLength={60} {...field('name')} />
          </label>
        )}
        <label className="form-field">
          <span className="field-label">Email</span>
          <input className="input" type="email" autoComplete="email" required {...field('email')} />
        </label>
        <label className="form-field">
          <span className="field-label">Password</span>
          <input
            className="input"
            type="password"
            autoComplete={creating ? 'new-password' : 'current-password'}
            required
            minLength={8}
            {...field('password')}
          />
          {creating && <span className="field-hint">At least 8 characters.</span>}
        </label>
        {error && (
          <p className="notice notice-error" role="alert">
            {error}
          </p>
        )}
        <Button type="submit" variant="primary" block loading={busy} disabled={busy}>
          {creating ? 'Create account' : 'Sign in'}
        </Button>
      </form>
      <p className="dialog-foot">
        {creating ? 'Already have an account? ' : 'New to Inkspin? '}
        <button type="button" className="link-button" onClick={() => openDialog(creating ? 'signin' : 'signup', snap.reason)}>
          {creating ? 'Sign in' : 'Create an account'}
        </button>
      </p>
    </Dialog>
  )
}

export default AuthDialog
