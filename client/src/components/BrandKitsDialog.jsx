import { useEffect, useState } from 'react'
import { useSnapshot } from 'valtio'

import { account, backToDesigns, closeDialog, flash, refreshKits } from '../store/account'
import * as api from '../config/api'
import { Fonts } from '../config/constants'
import Button from './Button'
import Dialog from './Dialog'
import Icon from './Icon'
import useKitLogos from './useKitLogos'

// The server refuses longer data URLs than this.
const MAX_LOGO_CHARS = 480_000
const MAX_COLORS = 12
const MAX_FONTS = 8
const HEX = /^#[0-9a-f]{6}$/i
const EMPTY = { id: null, name: '', colors: [], fonts: [], logo: null }

const readFile = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(new Error('That file couldn’t be read.'))
    reader.readAsDataURL(file)
  })

const loadImage = (src) =>
  new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('That file isn’t an image Inkspin can read.'))
    image.src = src
  })

// Keeps a small file as it is. A large one is scaled down to a PNG, so the
// person never has to resize a logo by hand.
async function prepareLogo(file) {
  if (!file.type.startsWith('image/')) throw new Error('The logo must be an image, such as a PNG or SVG.')
  const original = await readFile(file)
  const image = await loadImage(original)
  if (original.length <= MAX_LOGO_CHARS) return original
  for (let side = 1200; side >= 200; side = Math.round(side * 0.7)) {
    const scale = Math.min(1, side / Math.max(image.width, image.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.width * scale))
    canvas.height = Math.max(1, Math.round(image.height * scale))
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height)
    const data = canvas.toDataURL('image/png')
    if (data.length <= MAX_LOGO_CHARS) return data
  }
  throw new Error('That logo is too detailed to store. Try a simpler version.')
}

const LogoUpload = ({ logo, onChange, onError }) => {
  const [dragging, setDragging] = useState(false)
  const [busy, setBusy] = useState(false)

  const pick = async (file) => {
    if (!file) return
    setBusy(true)
    onError('')
    try {
      onChange(await prepareLogo(file))
    } catch (err) {
      onError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="kit-field">
      <span className="field-label">Logo</span>
      <label
        className="dropzone logo-drop"
        data-dragging={dragging}
        data-filled={Boolean(logo)}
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
        <input
          type="file"
          accept="image/png,image/jpeg,image/svg+xml,image/webp"
          onChange={(e) => {
            pick(e.target.files?.[0])
            e.target.value = '' // so the same file can be chosen again
          }}
        />
        {logo ? (
          <img src={logo} alt="Current logo" />
        ) : (
          <>
            <Icon name="upload" size={24} />
            <span>
              <strong>{busy ? 'Reading the image…' : 'Upload a logo'}</strong>
              <br />
              or drop it here
            </span>
            <span className="field-hint">PNG or SVG with a clear background works best</span>
          </>
        )}
      </label>
      {logo && (
        <div className="logo-actions">
          <span className="field-hint">Click the logo to replace it.</span>
          <button type="button" className="link-button" onClick={() => onChange(null)}>
            Remove
          </button>
        </div>
      )}
    </div>
  )
}

const ColorEditor = ({ colors, onChange }) => {
  const [draft, setDraft] = useState('#1f6feb')
  const hex = (draft.startsWith('#') ? draft : `#${draft}`).toLowerCase()
  const full = colors.length >= MAX_COLORS
  const canAdd = HEX.test(hex) && !colors.includes(hex) && !full

  const add = () => {
    if (canAdd) onChange([...colors, hex])
  }

  return (
    <div className="kit-field">
      <span className="field-label">Colors</span>
      {colors.length > 0 && (
        <ul className="color-chips">
          {colors.map((c) => (
            <li key={c}>
              <button type="button" className="color-chip" aria-label={`Remove ${c}`} onClick={() => onChange(colors.filter((x) => x !== c))}>
                <span className="color-chip-fill" style={{ background: c }}>
                  <Icon name="close" size={16} strokeWidth={2.5} />
                </span>
                <span className="tabular">{c.toUpperCase()}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="color-add">
        <label className="color-well" style={{ background: HEX.test(hex) ? hex : '#ffffff' }}>
          <span className="sr-only">Pick a color</span>
          <input type="color" value={HEX.test(hex) ? hex : '#1f6feb'} onChange={(e) => setDraft(e.target.value)} />
        </label>
        <input
          className="input tabular"
          aria-label="Hex color"
          value={draft}
          maxLength={7}
          onChange={(e) => setDraft(e.target.value.trim())}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return
            e.preventDefault()
            add()
          }}
        />
        <Button variant="secondary" icon="plus" disabled={!canAdd} onClick={add}>
          Add
        </Button>
      </div>
      <span className="field-hint">{full ? 'A kit holds up to 12 colors.' : 'Pick a color or type its hex code. Click a color to remove it.'}</span>
    </div>
  )
}

const FontEditor = ({ fonts, onChange }) => {
  const [draft, setDraft] = useState('')
  const full = fonts.length >= MAX_FONTS
  const has = (name) => fonts.some((f) => f.toLowerCase() === name.toLowerCase())
  const add = (name) => {
    const clean = name.trim()
    if (clean && !has(clean) && !full) onChange([...fonts, clean])
    setDraft('')
  }
  const suggestions = Fonts.filter((f) => !has(f.family))

  return (
    <div className="kit-field">
      <label className="field-label" htmlFor="kit-font">
        Fonts
      </label>
      {fonts.length > 0 && (
        <ul className="font-chips">
          {fonts.map((f) => (
            <li key={f}>
              <button type="button" className="font-chip" style={{ fontFamily: `"${f}"` }} aria-label={`Remove ${f}`} onClick={() => onChange(fonts.filter((x) => x !== f))}>
                {f}
                <Icon name="close" size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <input
        id="kit-font"
        className="input"
        value={draft}
        maxLength={60}
        disabled={full}
        placeholder="Type a font name and press Enter"
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => add(draft)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' && e.key !== ',') return
          e.preventDefault()
          add(draft)
        }}
      />
      {!full && suggestions.length > 0 && (
        <div className="font-suggestions">
          {suggestions.map((f) => (
            <button key={f.family} type="button" className="idea" style={{ fontFamily: `"${f.family}"` }} onClick={() => add(f.family)}>
              + {f.family}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// A workspace's brand kits: logo, colors and fonts. Colors show up in the
// designer's Brand colors and logos can be added as a layer. Editors manage them.
const BrandKitsDialog = () => {
  const snap = useSnapshot(account)
  const target = snap.target
  const open = snap.dialog === 'kits' && Boolean(target)
  const role = snap.workspaces.find((w) => w.id === target?.id)?.role
  const canEdit = role === 'owner' || role === 'editor'
  const [kits, setKits] = useState(null)
  const [form, setForm] = useState(null) // null shows the list
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const logos = useKitLogos(target?.id, open ? kits : null)

  const loadKits = async () => {
    const data = await api.listBrandKits(target.id)
    setKits(data.brandKits)
  }

  useEffect(() => {
    if (!open) return
    setForm(null)
    setError('')
    setKits(null)
    loadKits().catch((err) => setError(err.message))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, target])

  const set = (changes) => setForm((f) => ({ ...f, ...changes }))

  const edit = async (kit) => {
    setError('')
    try {
      const { brandKit } = await api.getBrandKit(target.id, kit.id)
      setForm({ id: brandKit.id, name: brandKit.name, colors: brandKit.colors, fonts: brandKit.fonts, logo: brandKit.logo })
    } catch (err) {
      setError(err.message)
    }
  }

  const back = () => {
    setError('')
    setForm(null)
  }

  const refreshAll = async () => {
    await loadKits()
    if (target.id === account.workspaceId) await refreshKits()
  }

  const save = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    const { id, ...body } = form
    try {
      if (id) await api.updateBrandKit(target.id, id, body)
      else await api.createBrandKit(target.id, body)
      await refreshAll()
      flash(id ? `Saved “${body.name}”.` : `Added the brand kit “${body.name}”.`)
      setForm(null)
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
      await refreshAll()
    } catch (err) {
      setError(err.message)
    }
  }

  const title = form ? (form.id ? 'Edit brand kit' : 'New brand kit') : 'Brand kits'

  return (
    <Dialog open={open} onClose={closeDialog} onBack={form ? back : backToDesigns} title={title} wide>
      {error && (
        <p className="notice notice-error" role="alert">
          {error}
        </p>
      )}

      {!form && (
        <>
          <p className="dialog-lede">
            {target?.personal ? 'Your own colors, fonts and logos.' : `Colors, fonts and logos shared by everyone in ${target?.name ?? ''}.`}
          </p>
          {!kits && !error && <p className="status-line">Loading brand kits…</p>}
          {kits?.length === 0 && !canEdit && <p className="empty-state">No brand kits yet.</p>}
          {kits && (
            <ul className="kit-grid">
              {kits.map((k) => (
                <li key={k.id} className="kit-card">
                  <div className="kit-art">
                    {logos[k.id] ? (
                      <img src={logos[k.id]} alt={`${k.name} logo`} />
                    ) : (
                      <span className="kit-monogram" aria-hidden="true">
                        {k.name.trim().charAt(0).toUpperCase()}
                      </span>
                    )}
                  </div>
                  <div className="kit-band">
                    {k.colors.map((c) => (
                      <span key={c} style={{ background: c }} title={c.toUpperCase()} />
                    ))}
                  </div>
                  <div className="kit-meta">
                    <span className="design-name">{k.name}</span>
                    <span className="layer-sub">{k.fonts.length ? k.fonts.join(', ') : 'No fonts added'}</span>
                    {canEdit && (
                      <div className="kit-card-actions">
                        <Button variant="secondary" size="small" onClick={() => edit(k)}>
                          Edit
                        </Button>
                        <Button variant="ghost" size="small" icon="trash" aria-label={`Delete ${k.name}`} title="Delete" onClick={() => remove(k)} />
                      </div>
                    )}
                  </div>
                </li>
              ))}
              {canEdit && (
                <li className="kit-new">
                  <button type="button" onClick={() => setForm(EMPTY)}>
                    <Icon name="plus" size={24} />
                    <strong>New brand kit</strong>
                    <span className="field-hint">Logo, colors and fonts</span>
                  </button>
                </li>
              )}
            </ul>
          )}
        </>
      )}

      {form && (
        <form className="kit-form" onSubmit={save}>
          <LogoUpload logo={form.logo} onChange={(logo) => set({ logo })} onError={setError} />
          <div className="kit-fields">
            <label className="kit-field">
              <span className="field-label">Name</span>
              <input className="input" required maxLength={60} placeholder="Fest 2026" value={form.name} onChange={(e) => set({ name: e.target.value })} />
            </label>
            <ColorEditor colors={form.colors} onChange={(colors) => set({ colors })} />
            <FontEditor fonts={form.fonts} onChange={(fonts) => set({ fonts })} />
          </div>
          <div className="dialog-footer kit-footer">
            <Button variant="ghost" onClick={back}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={busy} disabled={busy || !form.name.trim()}>
              {form.id ? 'Save changes' : 'Add brand kit'}
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  )
}

export default BrandKitsDialog
