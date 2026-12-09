import { useEffect, useState } from 'react'
import { useSnapshot } from 'valtio'

import state from '../store'
import { addImageLayer, setPattern } from '../store/actions'
import { Products } from '../config/products'
import { reader, removeFlatBackground } from '../config/helpers'
import Button from './Button'
import Icon from './Icon'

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
    </>
  )
}

export default UploadPanel
