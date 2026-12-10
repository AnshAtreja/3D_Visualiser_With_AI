import { useEffect, useState } from 'react'
import { useSnapshot } from 'valtio'

import { account, backToDesigns, currentWorkspace, flash, refreshKits } from '../store/account'
import * as api from '../config/api'
import Button from './Button'
import Dialog from './Dialog'

const MAX_LOGO_BYTES = 350 * 1024
const HEX = /^#[0-9a-f]{6}$/i
const EMPTY = { id: null, name: '', colors: [], fonts: '', logo: null, hasLogo: false }

const readFile = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(new Error('That file couldn’t be read.'))
    reader.readAsDataURL(file)
  })

// A workspace's brand kits: a name, the colours and fonts to reuse, and a
// logo. Colours show up in the designer's Brand colours; logos can be added as
// a layer. Editors manage them.
const BrandKitsDialog = () => {
  const snap = useSnapshot(account)
  const target = snap.target
  const open = snap.dialog === 'kits' && Boolean(target)
  const workspace = currentWorkspace()
  const role = snap.workspaces.find((w) => w.id === target?.id)?.role
  const canEdit = role === 'owner' || role === 'editor'
  const [kits, setKits] = useState(null)
  const [form, setForm] = useState(EMPTY)
  const [colorInput, setColorInput] = useState('#1f6feb')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const loadKits = async () => {
    const data = await api.listBrandKits(target.id)
    setKits(data.brandKits)
  }

  useEffect(() => {
    if (!open) return
    setForm(EMPTY)
    setError('')
    setKits(null)
    loadKits().catch((err) => setError(err.message))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, target])

  const edit = async (kit) => {
    setError('')
    try {
      const { brandKit } = await api.getBrandKit(target.id, kit.id)
      setForm({ id: brandKit.id, name: brandKit.name, colors: brandKit.colors, fonts: brandKit.fonts.join(', '), logo: brandKit.logo, hasLogo: brandKit.hasLogo })
    } catch (err) {
      setError(err.message)
    }
  }

  const addColor = () => {
    const hex = colorInput.toLowerCase()
    if (!HEX.test(hex)) return setError('Pick a colour, or type a hex colour like #1f6feb.')
    if (form.colors.includes(hex) || form.colors.length >= 12) return
    setForm((f) => ({ ...f, colors: [...f.colors, hex] }))
  }

  const pickLogo = async (file) => {
    if (!file) return
    if (!file.type.startsWith('image/')) return setError('The logo must be an image, such as a PNG or SVG.')
    const data = await readFile(file)
    if (data.length > MAX_LOGO_BYTES) return setError('That logo is too large. Use an image under about 350 KB.')
    setForm((f) => ({ ...f, logo: data, hasLogo: true }))
  }

  const save = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    const body = {
      name: form.name,
      colors: form.colors,
      fonts: form.fonts.split(',').map((f) => f.trim()).filter(Boolean),
      logo: form.logo,
    }
    try {
      if (form.id) await api.updateBrandKit(target.id, form.id, body)
      else await api.createBrandKit(target.id, body)
      await loadKits()
      if (target.id === account.workspaceId) await refreshKits()
      flash(form.id ? `Saved “${body.name}”.` : `Added the brand kit “${body.name}”.`)
      setForm(EMPTY)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const remove = async (kit) => {
    if (!window.confirm(`Delete the brand kit “${kit.name}”?`)) return
    setError('')
    try {
      await api.deleteBrandKit(target.id, kit.id)
      if (form.id === kit.id) setForm(EMPTY)
      await loadKits()
      if (target.id === account.workspaceId) await refreshKits()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <Dialog open={open} onClose={backToDesigns} title={`Brand kits in “${workspace?.personal ? 'Personal' : (workspace?.name ?? '')}”`} wide>
      {error && (
        <p className="notice notice-error" role="alert">
          {error}
        </p>
      )}
      {!kits && !error && <p className="status-line">Loading brand kits…</p>}
      {kits?.length === 0 && <p className="empty-state">No brand kits yet. A kit keeps a club’s colours, fonts and logo in one place.</p>}
      {kits?.length > 0 && (
        <ul className="kit-list">
          {kits.map((k) => (
            <li key={k.id} className="kit-row">
              <span className="design-info">
                <span className="design-name">{k.name}</span>
                <span className="kit-swatches" aria-hidden="true">
                  {k.colors.map((c) => (
                    <span key={c} className="kit-chip" style={{ background: c }} />
                  ))}
                </span>
                <span className="layer-sub">
                  {k.fonts.length ? k.fonts.join(', ') : 'No fonts'}
                  {k.hasLogo ? ' · logo' : ''}
                </span>
              </span>
              {canEdit && (
                <span className="design-tools">
                  <Button variant="ghost" onClick={() => edit(k)}>
                    Edit
                  </Button>
                  <Button variant="ghost" icon="trash" aria-label={`Delete ${k.name}`} onClick={() => remove(k)} />
                </span>
              )}
            </li>
          ))}
        </ul>
      )}

      {canEdit && (
        <form className="kit-form" onSubmit={save}>
          <h3 className="form-title">{form.id ? 'Edit brand kit' : 'New brand kit'}</h3>
          <label className="workspace-picker">
            <span className="field-label">Name</span>
            <input className="input" required maxLength={60} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </label>

          <div className="kit-colors">
            <span className="field-label">Colours</span>
            <div className="kit-swatches">
              {form.colors.map((c) => (
                <button key={c} type="button" className="kit-chip kit-chip-button" style={{ background: c }} aria-label={`Remove ${c}`} title={`Remove ${c}`} onClick={() => setForm({ ...form, colors: form.colors.filter((x) => x !== c) })} />
              ))}
            </div>
            <div className="share-link-row">
              <input type="color" value={colorInput} onChange={(e) => setColorInput(e.target.value)} aria-label="Colour to add" />
              <input className="input tabular" value={colorInput} onChange={(e) => setColorInput(e.target.value)} aria-label="Hex colour" maxLength={7} />
              <Button variant="secondary" onClick={addColor}>
                Add colour
              </Button>
            </div>
          </div>

          <label className="workspace-picker">
            <span className="field-label">Fonts, separated by commas</span>
            <input className="input" value={form.fonts} onChange={(e) => setForm({ ...form, fonts: e.target.value })} placeholder="Inter, Playfair Display" />
          </label>

          <div className="kit-logo">
            <span className="field-label">Logo</span>
            {form.logo && <img className="kit-logo-preview" src={form.logo} alt="Logo preview" />}
            <input type="file" accept="image/*" aria-label="Choose a logo" onChange={(e) => pickLogo(e.target.files?.[0]).catch((err) => setError(err.message))} />
            {form.logo && (
              <Button variant="ghost" onClick={() => setForm({ ...form, logo: null, hasLogo: false })}>
                Remove logo
              </Button>
            )}
          </div>

          <div className="dialog-footer">
            {form.id && (
              <Button variant="ghost" onClick={() => setForm(EMPTY)}>
                Cancel edit
              </Button>
            )}
            <Button type="submit" variant="primary" loading={busy} disabled={busy || !form.name.trim()}>
              {form.id ? 'Save kit' : 'Add kit'}
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  )
}

export default BrandKitsDialog
