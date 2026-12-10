import { useState } from 'react'
import { useSnapshot } from 'valtio'

import state from '../store'
import { account, flash, openDialog } from '../store/account'
import { saveDesign } from '../store/cloud'
import { Products } from '../config/products'
import Button from './Button'

// Saves the current design to the account. The first save asks for a name;
// later saves update the same design.
const SaveButton = () => {
  const snap = useSnapshot(state)
  const acct = useSnapshot(account)
  const [busy, setBusy] = useState(false)

  if (acct.status === 'off' || acct.status === 'checking') return null

  const save = async () => {
    if (acct.status !== 'signed-in') {
      openDialog('signin', 'Sign in to save this design to your account.')
      return
    }
    const link = state.cloud[state.model]
    const name = link?.name ?? window.prompt('Name this design', `My ${Products[state.model].label.toLowerCase()}`)?.trim()
    if (!name) return
    setBusy(true)
    try {
      const saved = await saveDesign(name)
      flash(`Saved “${saved.name}” to your account.`)
    } catch (err) {
      flash(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Button
      variant="secondary"
      icon="cloud"
      collapse
      loading={busy}
      disabled={busy}
      title={snap.cloud[snap.model] ? `Save changes to “${snap.cloud[snap.model].name}”` : 'Save to your account'}
      onClick={save}
    >
      Save
    </Button>
  )
}

export default SaveButton
