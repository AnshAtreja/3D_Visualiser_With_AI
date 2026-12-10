import { useEffect, useState } from 'react'
import { useSnapshot } from 'valtio'

import { account, backToDesigns, flash } from '../store/account'
import { shareUrl } from '../store/cloud'
import * as api from '../config/api'
import Button from './Button'
import Dialog from './Dialog'

const ENDS = [
  { value: 'never', label: 'Never', days: null },
  { value: '1', label: 'After 1 day', days: 1 },
  { value: '7', label: 'After 7 days', days: 7 },
  { value: '30', label: 'After 30 days', days: 30 },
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
    setEnds(design.shareExpiresAt ? '7' : 'never')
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

  const create = () =>
    run(async () => {
      const option = ENDS.find((o) => o.value === ends)
      const result = await api.shareDesign(design.id, option.days)
      setShareId(result.shareId)
      setExpiresAt(result.expiresAt)
      flash('Share link ready. Copy it and send it to anyone.')
    })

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
    <Dialog open={open} onClose={backToDesigns} title={`Share “${design?.name ?? ''}”`}>
      {error && (
        <p className="notice notice-error" role="alert">
          {error}
        </p>
      )}
      {shareId && !ended ? (
        <>
          <p className="field-hint">
            Anyone with the link opens their own copy of this design, without an account. It always shows your latest save.
            {expiresAt ? ` The link ends on ${when.format(new Date(expiresAt))}.` : ' The link never ends.'}
          </p>
          <div className="share-link-row">
            <input className="input tabular" readOnly value={shareUrl(shareId)} aria-label="Share link" onFocus={(e) => e.target.select()} />
            <Button variant="secondary" icon="copy" onClick={copy}>
              Copy
            </Button>
          </div>
        </>
      ) : (
        <p className="field-hint">
          {ended ? 'This link has ended. Make a new one to share again.' : 'This design isn’t shared. Make a link to share a read-only copy.'}
        </p>
      )}

      <div className="share-options">
        <label className="workspace-picker">
          <span className="field-label">Link ends</span>
          <select className="input" value={ends} onChange={(e) => setEnds(e.target.value)} disabled={busy}>
            {ENDS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <Button variant="primary" loading={busy} disabled={busy} onClick={create}>
          {shareId ? 'Update end date' : 'Make link'}
        </Button>
      </div>

      {shareId && (
        <div className="share-options">
          <Button variant="secondary" disabled={busy} onClick={regenerate}>
            Make a new link
          </Button>
          <Button variant="ghost" disabled={busy} onClick={stop}>
            Stop sharing
          </Button>
        </div>
      )}
    </Dialog>
  )
}

export default ShareDialog
