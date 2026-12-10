import { useState } from 'react'
import { useSnapshot } from 'valtio'

import state from '../store'
import { addAsset, addImageLayer, setPattern } from '../store/actions'
import { PatternIdeas, PromptIdeas } from '../config/constants'
import { Products } from '../config/products'
import { removeFlatBackground } from '../config/helpers'
import { generateImage } from '../config/api'
import { account, openDialog } from '../store/account'
import Button from './Button'

const MAX_PROMPT = 1000

const AIPanel = ({ status, onDone }) => {
  const snap = useSnapshot(state)
  const product = Products[snap.model]
  const [prompt, setPrompt] = useState('')
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState('')

  const acct = useSnapshot(account)
  // The server only makes images for signed-in users.
  const needsSignIn = status?.needsLogin && acct.status !== 'signed-in'
  const notReady = (status && !status.ready) || needsSignIn
  const trimmed = prompt.trim()

  const use = async (type, src) => {
    if (type === 'pattern') setPattern(src)
    else addImageLayer(state.knockoutBackground ? await removeFlatBackground(src) : src, { name: 'AI design' })
    onDone?.()
  }

  const generate = async (type) => {
    if (!trimmed) {
      setError('Describe the image you want first.')
      return
    }
    setBusy(type)
    setError('')
    try {
      // The server calls a design 'logo' and an all-over pattern 'full'.
      const src = await generateImage({ prompt: trimmed, type: type === 'pattern' ? 'full' : 'logo' })
      state.generated = [{ id: Date.now(), assetId: addAsset(src), type, prompt: trimmed }, ...state.generated].slice(0, 8)
      await use(type, src)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(null)
    }
  }

  return (
    <>
      {status?.error && (
        <p className="notice notice-error" role="alert">
          {status.error}
        </p>
      )}
      {needsSignIn && (
        <div className="notice notice-action">
          <span>Sign in to make designs with AI.</span>
          <Button variant="primary" onClick={() => openDialog('signin', 'Sign in to make designs with AI.')}>
            Sign in
          </Button>
        </div>
      )}
      {status && !status.ready && !status.error && (
        <p className="notice">
          AI images aren’t set up yet. Add an API key to <code>server/.env</code> and restart the server. The README
          lists the supported services.
        </p>
      )}

      <section className="panel-section">
        <label htmlFor="ai-prompt" className="field-label">
          Describe your design
        </label>
        <textarea
          id="ai-prompt"
          className="textarea"
          placeholder="A fox in a space helmet, bold flat colors"
          rows={3}
          maxLength={MAX_PROMPT}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !busy) generate('design')
          }}
        />
        <div className="ideas" aria-label="Design ideas">
          {PromptIdeas.map((idea) => (
            <button key={idea.label} type="button" className="idea" onClick={() => setPrompt(idea.prompt)}>
              {idea.label}
            </button>
          ))}
          {product.pattern &&
            PatternIdeas.map((idea) => (
              <button key={idea.label} type="button" className="idea idea-pattern" onClick={() => setPrompt(idea.prompt)}>
                {idea.label}
              </button>
            ))}
        </div>
      </section>

      <div className="stack">
        <Button variant="primary" block disabled={!!busy || notReady} loading={busy === 'design'} onClick={() => generate('design')}>
          {busy === 'design' ? 'Generating…' : 'Generate design'}
        </Button>
        {product.pattern && (
          <Button block disabled={!!busy || notReady} loading={busy === 'pattern'} onClick={() => generate('pattern')}>
            {busy === 'pattern' ? 'Generating…' : 'Generate all-over pattern'}
          </Button>
        )}
      </div>

      <p className="status-line" aria-live="polite">
        {busy ? 'Usually takes 5 to 20 seconds.' : status?.ready ? `Images by ${status.label}.` : null}
      </p>

      {error && (
        <p className="notice notice-error" role="alert">
          {error}
        </p>
      )}

      {snap.generated.length > 0 && (
        <section className="panel-section" aria-labelledby="recent-label">
          <h2 id="recent-label" className="field-label">
            Recent
          </h2>
          <div className="history">
            {snap.generated.map((item) => (
              <button
                key={item.id}
                type="button"
                className="history-item"
                title={item.prompt}
                aria-label={`Use “${item.prompt}” again`}
                disabled={item.type === 'pattern' && !product.pattern}
                onClick={() => use(item.type, state.assets[item.assetId])}
              >
                <img className="thumb" src={state.assets[item.assetId]} alt="" />
                <span className="history-badge">{item.type === 'pattern' ? 'Pattern' : 'Design'}</span>
              </button>
            ))}
          </div>
        </section>
      )}
    </>
  )
}

export default AIPanel
