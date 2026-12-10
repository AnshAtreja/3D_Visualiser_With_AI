import { useEffect, useRef, useState } from 'react'
import { useSnapshot } from 'valtio'

import { account, openDialog, signOut } from '../store/account'
import Button from './Button'
import Icon from './Icon'

// "Sign in" when signed out; the user's initial, with a menu, when signed in.
const AccountMenu = () => {
  const snap = useSnapshot(account)
  const [open, setOpen] = useState(false)
  const root = useRef(null)

  useEffect(() => {
    if (!open) return
    const close = (e) => {
      if (e.type === 'keydown' ? e.key === 'Escape' : !root.current?.contains(e.target)) setOpen(false)
    }
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', close)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', close)
    }
  }, [open])

  if (snap.status === 'off' || snap.status === 'checking') return null
  if (snap.status === 'signed-out') {
    return (
      <Button variant="ghost" icon="user" collapse onClick={() => openDialog('signin')}>
        Sign in
      </Button>
    )
  }

  const pick = (fn) => () => {
    setOpen(false)
    fn()
  }

  return (
    <div className="menu-root" ref={root}>
      <button
        type="button"
        className="avatar"
        aria-label={`Account: ${snap.user.name}`}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((o) => !o)}
      >
        {snap.user.name.trim().charAt(0).toUpperCase()}
      </button>
      {open && (
        <div className="menu" role="menu">
          <div className="menu-head">
            <span className="layer-title">{snap.user.name}</span>
            <span className="layer-sub">{snap.user.email}</span>
          </div>
          <button type="button" role="menuitem" className="menu-item" onClick={pick(() => openDialog('designs'))}>
            <Icon name="grid" />
            My designs
          </button>
          <button type="button" role="menuitem" className="menu-item" onClick={pick(() => openDialog('settings'))}>
            <Icon name="user" />
            Account settings
          </button>
          <button type="button" role="menuitem" className="menu-item" onClick={pick(signOut)}>
            <Icon name="logout" />
            Sign out
          </button>
        </div>
      )}
    </div>
  )
}

export default AccountMenu
