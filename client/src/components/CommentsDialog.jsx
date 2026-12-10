import { useEffect, useState } from 'react'
import { useSnapshot } from 'valtio'

import { account, backToDesigns, closeDialog, currentWorkspace } from '../store/account'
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
    <Dialog open={open} onClose={closeDialog} onBack={backToDesigns} title="Comments">
      <p className="dialog-lede">{design?.name}</p>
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
              <span className="initial" aria-hidden="true">
                {c.authorName.trim().charAt(0).toUpperCase()}
              </span>
              <div className="row-text">
                <div className="comment-head">
                  <span className="design-name">{c.authorName}</span>
                  <span className="field-hint">{when.format(new Date(c.createdAt))}</span>
                </div>
                <p className="comment-body">{c.body}</p>
              </div>
              {(mine(c) || isOwner) && (
                <Button variant="ghost" size="small" icon="trash" aria-label="Delete comment" title="Delete" onClick={() => remove(c)} />
              )}
            </li>
          ))}
        </ul>
      )}
      <form className="comment-form" onSubmit={post}>
        <textarea
          className="textarea"
          aria-label="Add a comment"
          placeholder="Add a comment"
          rows={3}
          maxLength={1000}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && text.trim() && !busy) post(e)
          }}
        />
        <div className="dialog-footer">
          <Button type="submit" variant="primary" loading={busy} disabled={busy || !text.trim()}>
            Post
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

export default CommentsDialog
