import { useEffect, useState } from 'react'
import { useSnapshot } from 'valtio'

import state from '../store'
import { account, currentWorkspace } from '../store/account'
import { getBrandKit } from '../config/api'
import { addImageLayer, setPattern } from '../store/actions'
import { Products } from '../config/products'
import { reader, removeFlatBackground } from '../config/helpers'
import Button from './Button'
import Icon from './Icon'
import useKitLogos from './useKitLogos'

const MAX_BYTES = 15 * 1024 * 1024

const UploadPanel = ({ onDone }) => {
  const snap = useSnapshot(state)
  const product = Products[snap.model]
  const placementLabel = product.placements[snap.activePlacement]?.label.toLowerCase()
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState(null)
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(null)

  useEffect(() => {
    if (!file) return setPreview(null)
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  const acct = useSnapshot(account)
  const logoKits = acct.kits.filter((k) => k.hasLogo)
  const logos = useKitLogos(acct.workspaceId, logoKits)

  // Adds a brand kit's logo as an image layer on the current placement.
  const addLogo = async (kit) => {
    setBusy('logo')
    setError('')
    try {
      const { brandKit } = await getBrandKit(currentWorkspace().id, kit.id)
      addImageLayer(brandKit.logo, { name: `${kit.name} logo` })
      onDone?.()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(null)
    }
  }

  const pick = (picked) => {
    setError('')
    if (!picked) return
    if (!picked.type.startsWith('image/')) return setError('That file isn’t an image. Choose a PNG, JPG, WebP or SVG.')
    if (picked.size > MAX_BYTES) return setError('That image is larger than 15 MB. Choose a smaller file.')
    setFile(picked)
  }

  const apply = async (as) => {
    if (!file) return
    setBusy(as)
    try {
      const src = await reader(file)
      if (as === 'pattern') setPattern(src)
      else addImageLayer(state.knockoutBackground ? await removeFlatBackground(src) : src, { name: file.name.replace(/\.[^.]+$/, '') })
      setFile(null)
      onDone?.()
    } catch (err) {
      setError(err.message || 'Could not read that image.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <>
      <label
        className="dropzone"
        data-dragging={dragging}
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragging(false)
          pick(e.dataTransfer.files?.[0])
        }}
      >
        <input type="file" accept="image/*" onChange={(e) => pick(e.target.files?.[0])} />
        <Icon name="upload" size={24} />
        <span>
          <strong>Choose an image</strong> or drop it here
        </span>
        <span className="field-hint">For sharp prints, use at least 3000 px wide</span>
      </label>

      {file && (
        <div className="file-preview">
          {preview && <img className="thumb" src={preview} alt="" />}
          <div className="min-w-0">
            <p className="file-name">{file.name}</p>
            <p className="field-hint tabular">{Math.max(1, Math.round(file.size / 1024))} KB</p>
          </div>
        </div>
      )}

      {error && (
        <p className="notice notice-error" role="alert">
          {error}
        </p>
      )}

      <label className="check">
        <input
          type="checkbox"
          checked={snap.knockoutBackground}
          onChange={(e) => (state.knockoutBackground = e.target.checked)}
        />
        Remove a plain background
      </label>

      <div className="stack">
        <Button variant="primary" block disabled={!file || !!busy} loading={busy === 'layer'} onClick={() => apply('layer')}>
          Add to {placementLabel}
        </Button>
        {product.pattern && (
          <Button block disabled={!file || !!busy} loading={busy === 'pattern'} onClick={() => apply('pattern')}>
            Use as all-over pattern
          </Button>
        )}
      </div>

      {logoKits.length > 0 && (
        <section className="panel-section" aria-labelledby="logo-label">
          <h2 id="logo-label" className="field-label">
            Brand logos
          </h2>
          <div className="logo-tiles">
            {logoKits.map((kit) => (
              <button key={kit.id} type="button" className="logo-tile" disabled={!!busy} aria-label={`Add the ${kit.name} logo`} onClick={() => addLogo(kit)}>
                {logos[kit.id] && <img src={logos[kit.id]} alt="" />}
                <span className="truncate">{kit.name}</span>
              </button>
            ))}
          </div>
          <span className="field-hint">Choose one to add it as a layer.</span>
        </section>
      )}
    </>
  )
}

export default UploadPanel
