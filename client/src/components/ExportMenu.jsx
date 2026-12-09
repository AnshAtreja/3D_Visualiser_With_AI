import { useEffect, useRef, useState } from 'react'

import { downloadMockup, exportPrintFiles, recordTurntable } from '../print/exporters'
import Button from './Button'
import Icon from './Icon'

const ExportMenu = () => {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(null)
  const [message, setMessage] = useState('')
  const root = useRef(null)

  useEffect(() => {
    if (!open) return
    const close = (e) => {
      if (e.type === 'keydown' ? e.key === 'Escape' : !root.current?.contains(e.target)) setOpen(false)
    }
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', close)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', close)
    }
  }, [open])

  const run = async (id, fn) => {
    setBusy(id)
    setMessage('')
    try {
      await fn()
    } catch (err) {
      setMessage(err.message)
    } finally {
      setBusy(null)
    }
  }

  const items = [
    { id: 'mockup', icon: 'image', title: 'Mockup image', sub: 'PNG of the current view', fn: downloadMockup },
    {
      id: 'print',
      icon: 'file',
      title: 'Print files',
      sub: 'One 300 DPI PNG per print area',
      fn: async () => {
        const files = await exportPrintFiles()
        setMessage(files.length ? `Downloaded ${files.length} file${files.length > 1 ? 's' : ''}.` : 'Add something to print first.')
      },
    },
    {
      id: 'video',
      icon: 'video',
      title: '360° video',
      sub: busy === 'video' ? 'Recording, keep this tab open…' : '5 second turntable, WebM',
      fn: () => recordTurntable(),
    },
  ]

  return (
    <div className="menu-root" ref={root}>
      <Button variant="primary" icon="download" collapse aria-label="Export" aria-expanded={open} aria-haspopup="menu" loading={!!busy} onClick={() => setOpen((o) => !o)}>
        Export
      </Button>
      {open && (
        <div className="menu" role="menu">
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              role="menuitem"
              className="menu-item"
              disabled={!!busy}
              onClick={() => run(item.id, item.fn)}
            >
              <Icon name={item.icon} />
              <span className="layer-text">
                <span className="layer-title">{item.title}</span>
                <span className="layer-sub">{item.sub}</span>
              </span>
            </button>
          ))}
          {message && (
            <p className="menu-message" role="status">
              {message}
            </p>
          )}
        </div>
      )}
    </div>
  )
}

export default ExportMenu
