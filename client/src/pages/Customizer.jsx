import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useSnapshot } from 'valtio'

import state from '../store'
import {
  canRedo,
  canUndo,
  copyDesignTo,
  duplicateLayer,
  findLayer,
  record,
  redo,
  removeLayer,
  setPlacement,
  setProduct,
  undo,
} from '../store/actions'
import { ProductList, Products } from '../config/products'
import { getAIStatus } from '../config/api'
import { AI_ENABLED } from '../config/features'
import { fade, slide } from '../config/motion'
import { AccountMenu, AIPanel, Button, ColorPanel, ExportMenu, Icon, LayersPanel, SaveButton, TextPanel, UploadPanel } from '../components'

const Tabs = [
  { id: 'color', label: 'Color', icon: 'palette' },
  { id: 'upload', label: 'Image', icon: 'image' },
  { id: 'text', label: 'Text', icon: 'text' },
  AI_ENABLED && { id: 'ai', label: 'AI', icon: 'sparkle' },
  { id: 'layers', label: 'Layers', icon: 'layers' },
].filter(Boolean)

const isTyping = (el) => el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))

// Undo/redo, delete, duplicate and nudge the selected print from the keyboard.
function useShortcuts(active) {
  useEffect(() => {
    if (!active) return
    const onKey = (e) => {
      const mod = e.metaKey || e.ctrlKey
      if (mod && e.key.toLowerCase() === 'z') {
        if (isTyping(document.activeElement)) return
        e.preventDefault()
        e.shiftKey ? redo() : undo()
        return
      }
      if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault()
        redo()
        return
      }
      if (isTyping(document.activeElement) || !state.selectedLayerId) return
      const id = state.selectedLayerId
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault()
        removeLayer(id)
      } else if (mod && e.key.toLowerCase() === 'd') {
        e.preventDefault()
        duplicateLayer(id)
      } else if (e.key.startsWith('Arrow')) {
        const layer = findLayer(id)
        if (!layer) return
        e.preventDefault()
        const step = e.shiftKey ? 0.05 : 0.01
        record(`nudge:${id}`)
        if (e.key === 'ArrowLeft') layer.x = Math.max(0, layer.x - step)
        if (e.key === 'ArrowRight') layer.x = Math.min(1, layer.x + step)
        if (e.key === 'ArrowUp') layer.y = Math.max(0, layer.y - step)
        if (e.key === 'ArrowDown') layer.y = Math.min(1, layer.y + step)
      } else if (e.key === 'Escape') {
        state.selectedLayerId = null
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [active])
}

const ProductSwitcher = () => {
  const snap = useSnapshot(state)
  const [copyFrom, setCopyFrom] = useState(null)

  const switchTo = (id) => {
    if (id === snap.model) return
    const hasDesign = state.designs[snap.model].layers.length > 0
    const targetEmpty = state.designs[id].layers.length === 0
    setCopyFrom(hasDesign && targetEmpty ? { from: snap.model, to: id } : null)
    setProduct(id)
  }

  return (
    <div className="product-switch">
      <div className="segmented" role="radiogroup" aria-label="Product">
        {ProductList.map((p) => (
          <button key={p.id} type="button" role="radio" aria-checked={snap.model === p.id} title={p.label} onClick={() => switchTo(p.id)}>
            <Icon name={p.icon} size={18} />
            <span className="segmented-label">{p.label}</span>
          </button>
        ))}
      </div>
      {copyFrom && snap.model === copyFrom.to && (
        <div className="copy-offer" role="status">
          <span>Bring your {Products[copyFrom.from].label.toLowerCase()} design over?</span>
          <Button
            variant="ghost"
            onClick={() => {
              setProduct(copyFrom.from)
              copyDesignTo(copyFrom.to)
              setProduct(copyFrom.to)
              setCopyFrom(null)
            }}
          >
            Copy it
          </Button>
          <Button variant="ghost" icon="close" aria-label="Dismiss" onClick={() => setCopyFrom(null)} />
        </div>
      )}
    </div>
  )
}

const Customizer = () => {
  const snap = useSnapshot(state)
  const product = Products[snap.model]
  const [activeTab, setActiveTab] = useState('color')
  const [aiStatus, setAIStatus] = useState(null)
  const tabRefs = useRef({})

  const isOpen = snap.current === 'customizer'
  useShortcuts(isOpen)

  useEffect(() => {
    if (!isOpen || !AI_ENABLED) return
    let cancelled = false
    getAIStatus()
      .then((status) => !cancelled && setAIStatus(status))
      .catch((err) => !cancelled && setAIStatus({ ready: false, error: err.message }))
    return () => {
      cancelled = true
    }
  }, [isOpen])

  // Picking a print on the model opens its settings.
  useEffect(() => {
    if (snap.selectedLayerId) setActiveTab('layers')
  }, [snap.selectedLayerId])

  const showLayers = () => setActiveTab('layers')

  const onTabKeyDown = (e) => {
    const index = Tabs.findIndex((t) => t.id === activeTab)
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    e.preventDefault()
    const next = Tabs[(index + step + Tabs.length) % Tabs.length].id
    setActiveTab(next)
    tabRefs.current[next]?.focus()
  }

  // Re-render undo buttons when history changes.
  void snap.historyVersion
  const layerCount = snap.designs[snap.model].layers.length

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.section key="customizer" className="overlay" aria-label={`${product.label} designer`} {...fade}>
          <header className="topbar">
            <div className="topbar-group">
              <Button variant="ghost" icon="back" collapse onClick={() => (state.current = 'home')}>
                Back
              </Button>
              <ProductSwitcher />
            </div>
            <div className="topbar-group">
              <div className="history-buttons">
                <Button variant="ghost" icon="undo" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!canUndo()} onClick={undo} />
                <Button variant="ghost" icon="redo" aria-label="Redo" title="Redo (Ctrl+Shift+Z)" disabled={!canRedo()} onClick={redo} />
              </div>
              <SaveButton />
              <ExportMenu />
              <div className="topbar-account">
                <AccountMenu />
              </div>
            </div>
          </header>

          <div className="workspace passthrough">
            <motion.aside className="tool-panel interactive" aria-label="Design tools" {...slide('left')}>
              <div className="tabs" role="tablist" aria-label="Design tools" onKeyDown={onTabKeyDown}>
                {Tabs.map((tab) => (
                  <button
                    key={tab.id}
                    ref={(el) => (tabRefs.current[tab.id] = el)}
                    id={`tab-${tab.id}`}
                    type="button"
                    role="tab"
                    className="tab"
                    aria-selected={activeTab === tab.id}
                    aria-controls={`panel-${tab.id}`}
                    tabIndex={activeTab === tab.id ? 0 : -1}
                    onClick={() => setActiveTab(tab.id)}
                  >
                    <Icon name={tab.icon} size={18} />
                    <span>{tab.label}</span>
                    {tab.id === 'layers' && layerCount > 0 && <span className="tab-count tabular">{layerCount}</span>}
                  </button>
                ))}
              </div>

              <div id="panel-color" role="tabpanel" aria-labelledby="tab-color" className="tab-panel" hidden={activeTab !== 'color'}>
                <ColorPanel />
              </div>
              <div id="panel-upload" role="tabpanel" aria-labelledby="tab-upload" className="tab-panel" hidden={activeTab !== 'upload'}>
                <UploadPanel onDone={showLayers} />
              </div>
              <div id="panel-text" role="tabpanel" aria-labelledby="tab-text" className="tab-panel" hidden={activeTab !== 'text'}>
                <TextPanel onDone={showLayers} />
              </div>
              {AI_ENABLED && (
                <div id="panel-ai" role="tabpanel" aria-labelledby="tab-ai" className="tab-panel" hidden={activeTab !== 'ai'}>
                  <AIPanel status={aiStatus} onDone={showLayers} />
                </div>
              )}
              <div id="panel-layers" role="tabpanel" aria-labelledby="tab-layers" className="tab-panel" hidden={activeTab !== 'layers'}>
                <LayersPanel />
              </div>
            </motion.aside>
          </div>

          <motion.div className="placebar" {...slide('up')}>
            <div className="segmented segmented-float" role="radiogroup" aria-label="Print area">
              {Object.entries(product.placements).map(([id, p]) => (
                <button key={id} type="button" role="radio" aria-checked={snap.activePlacement === id} onClick={() => setPlacement(id)}>
                  {p.label}
                </button>
              ))}
            </div>
            <label className="guides-toggle">
              <input type="checkbox" checked={snap.showGuides} onChange={(e) => (state.showGuides = e.target.checked)} />
              Show print area
            </label>
          </motion.div>
        </motion.section>
      )}
    </AnimatePresence>
  )
}

export default Customizer
