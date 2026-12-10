import { useEffect, useState } from 'react'
import { useSnapshot } from 'valtio'

import { account, backToDesigns, closeDialog, flash } from '../store/account'
import { shareUrl } from '../store/cloud'
import * as api from '../config/api'
import Button from './Button'
import Dialog from './Dialog'

const ENDS = [
  { value: 'never', label: 'Never', days: null },
  { value: '1', label: '1 day', days: 1 },
  { value: '7', label: '7 days', days: 7 },
  { value: '30', label: '30 days', days: 30 },
]
const when = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

// Share one design by a read-only link. The owner can set an end date, make
// a new link (the old one stops working), or turn sharing off.
const ShareDialog = () => {
  const snap = useSnapshot(account)
  const design = snap.target
  const open = snap.dialog === 'share' && Boolean(design)
  const [shareId, setShareId] = useState(null)
  const [expiresAt, setExpiresAt] = useState(null)
  const [ends, setEnds] = useState('never')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    setShareId(design.shareId ?? null)
    setExpiresAt(design.shareExpiresAt ?? null)
    setEnds(design.shareExpiresAt ? null : 'never') // an end date doesn't say which choice made it
    setError('')
  }, [open, design])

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

  // Makes the link, or changes when an existing one ends.
  const share = (value) =>
    run(async () => {
      const option = ENDS.find((o) => o.value === value) ?? ENDS[0]
      const result = await api.shareDesign(design.id, option.days)
      setShareId(result.shareId)
      setExpiresAt(result.expiresAt)
      setEnds(option.value)
      flash(shareId ? 'End date updated.' : 'Share link ready. Copy it and send it to anyone.')
    })

  const choose = (value) => (shareId ? share(value) : setEnds(value))

  const copy = async () => {
    const url = shareUrl(shareId)
    try {
      await navigator.clipboard.writeText(url)
      flash('Share link copied.')
    } catch {
      window.prompt('Copy this share link:', url)
    }
  }

  const regenerate = () =>
    run(async () => {
      const result = await api.regenerateShare(design.id)
      setShareId(result.shareId)
      flash('New link made. The old one no longer opens.')
    })

  const stop = () =>
    run(async () => {
      await api.stopSharing(design.id)
      setShareId(null)
      setExpiresAt(null)
      flash(`“${design.name}” is no longer shared. Its old link won’t open.`)
    })

  const ended = expiresAt && new Date(expiresAt) <= new Date()

  return (
    <Dialog open={open} onClose={closeDialog} onBack={backToDesigns} title="Share">
      <p className="dialog-lede">{design?.name}</p>
      {error && (
        <p className="notice notice-error" role="alert">
          {error}
        </p>
      )}
      <p className="field-hint">
        {shareId && !ended
          ? 'Anyone with this link gets their own copy, no account needed. It always shows your latest save.'
          : ended
            ? 'This link has ended. Choose how long a new one should last.'
            : 'Make a read-only link. Anyone with it gets their own copy, no account needed.'}
      </p>

      {shareId && !ended && (
        <div className="share-link-row">
          <input className="input tabular" readOnly value={shareUrl(shareId)} aria-label="Share link" onFocus={(e) => e.target.select()} />
          <Button variant="primary" icon="copy" onClick={copy}>
            Copy
          </Button>
        </div>
      )}

      <div className="kit-field">
        <span className="field-label" id="share-ends">
          Link ends after
        </span>
        <div className="segmented segmented-fill" role="radiogroup" aria-labelledby="share-ends">
          {ENDS.map((o) => (
            <button key={o.value} type="button" role="radio" aria-checked={ends === o.value} disabled={busy} onClick={() => choose(o.value)}>
              {o.label}
            </button>
          ))}
        </div>
        {shareId && !ended && (
          <span className="field-hint">{expiresAt ? `Ends on ${when.format(new Date(expiresAt))}.` : 'This link never ends.'}</span>
        )}
      </div>

      {!shareId || ended ? (
        <Button variant="primary" block icon="link" loading={busy} disabled={busy} onClick={() => share(ends)}>
          Make link
        </Button>
      ) : (
        <div className="dialog-footer split">
          <Button variant="ghost" className="text-danger" disabled={busy} onClick={stop}>
            Stop sharing
          </Button>
          <Button variant="secondary" disabled={busy} onClick={regenerate}>
            Replace with a new link
          </Button>
        </div>
      )}
    </Dialog>
  )
}

export default ShareDialog
