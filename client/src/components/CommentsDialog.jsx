import { useEffect, useState } from 'react'
import { useSnapshot } from 'valtio'

import { account, backToDesigns, currentWorkspace } from '../store/account'
import * as api from '../config/api'
import Button from './Button'
import Dialog from './Dialog'

const when = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

// Comments on one design, for everyone in its workspace. Authors can delete
// their own; owners can delete any.
const CommentsDialog = () => {
  const snap = useSnapshot(account)
  const design = snap.target
  const open = snap.dialog === 'comments' && Boolean(design)
  const workspace = currentWorkspace()
  const isOwner = workspace?.role === 'owner'
  const [comments, setComments] = useState(null)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    let cancelled = false
    setComments(null)
    setError('')
    api
      .listComments(design.id)
      .then((data) => !cancelled && setComments(data.comments))
      .catch((err) => !cancelled && setError(err.message))
    return () => {
      cancelled = true
    }
  }, [open, design])

  const post = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const { comment } = await api.addComment(design.id, text)
      setComments((list) => [...(list ?? []), comment])
      setText('')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const remove = async (comment) => {
    setError('')
    try {
      await api.deleteComment(design.id, comment.id)
      setComments((list) => list.filter((c) => c.id !== comment.id))
    } catch (err) {
      setError(err.message)
    }
  }

  // The list shows names, not ids, so match on the id from the account.
  const mine = (comment) => comment.userId && comment.userId === account.user?.id

  return (
    <Dialog open={open} onClose={backToDesigns} title={`Comments on “${design?.name ?? ''}”`}>
      {error && (
        <p className="notice notice-error" role="alert">
          {error}
        </p>
      )}
      {!comments && !error && <p className="status-line">Loading comments…</p>}
      {comments?.length === 0 && <p className="empty-state">No comments yet. Start the review below.</p>}
      {comments?.length > 0 && (
        <ul className="comment-list">
          {comments.map((c) => (
            <li key={c.id} className="comment">
              <div className="comment-head">
                <span className="layer-title">{c.authorName}</span>
                <span className="layer-sub">{when.format(new Date(c.createdAt))}</span>
                {(mine(c) || isOwner) && (
                  <button type="button" className="link-button" onClick={() => remove(c)}>
                    Delete
                  </button>
                )}
              </div>
              <p className="comment-body">{c.body}</p>
            </li>
          ))}
        </ul>
      )}
      <form className="comment-form" onSubmit={post}>
        <label className="field-label" htmlFor="comment-text">
          Add a comment
        </label>
        <textarea id="comment-text" className="input" rows={3} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} />
        <Button type="submit" variant="primary" loading={busy} disabled={busy || !text.trim()}>
          Post comment
        </Button>
      </form>
    </Dialog>
  )
}

export default CommentsDialog
