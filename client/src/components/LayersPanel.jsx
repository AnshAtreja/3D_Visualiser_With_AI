import { useEffect, useReducer } from 'react'
import { useSnapshot } from 'valtio'

import state from '../store'
import {
  duplicateLayer,
  removeLayer,
  removePattern,
  reorderLayer,
  selectLayer,
  updateLayer,
  updatePattern,
} from '../store/actions'
import { Products } from '../config/products'
import { AI_ENABLED } from '../config/features'
import { layerDpi } from '../print/compose'
import { loadImage } from '../print/assets'
import Button from './Button'
import Icon from './Icon'
import { FontPicker, InkPicker } from './TextPanel'

const Slider = ({ label, value, min, max, step, format, onChange, id }) => (
  <label className="slider">
    <span className="slider-head">
      <span>{label}</span>
      <output className="tabular">{format(value)}</output>
    </span>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      aria-describedby={id}
      onChange={(e) => onChange(Number(e.target.value))}
    />
  </label>
)

const quality = (dpi) => {
  if (dpi == null) return null
  if (dpi >= 250) return { label: 'Sharp', tone: 'good' }
  if (dpi >= 150) return { label: 'Fine', tone: 'ok' }
  return { label: 'Blurry when printed', tone: 'bad' }
}

const Inspector = ({ layer, product }) => {
  const snap = useSnapshot(state)
  const placement = product.placements[layer.placement]
  const dpi = layerDpi(layer, placement, snap.assets)
  // The DPI needs the image's pixel size; re-render once a new image loads.
  const [, imageLoaded] = useReducer((n) => n + 1, 0)
  const src = layer.type === 'image' ? snap.assets[layer.assetId] : null
  useEffect(() => {
    if (src && dpi == null) loadImage(src).then(imageLoaded, () => {})
  }, [src, dpi])
  const q = quality(dpi)
  const set = (changes, key) => updateLayer(layer.id, changes, key)

  return (
    <section className="inspector" aria-label={`Edit ${layer.name}`}>
      {layer.type === 'text' && (
        <>
          <label className="panel-section">
            <span className="field-label">Text</span>
            <input
              className="input"
              value={layer.text}
              maxLength={60}
              onChange={(e) => set({ text: e.target.value, name: e.target.value || 'Text' }, `${layer.id}:text`)}
            />
          </label>
          <FontPicker value={layer.font} onChange={(f) => set({ font: f.family, weight: f.weight })} />
          <InkPicker value={layer.fill} onChange={(fill) => set({ fill }, `${layer.id}:fill`)} />
        </>
      )}

      {q && (
        <p className={`quality quality-${q.tone}`}>
          <span className="quality-dot" aria-hidden="true" />
          Print quality: {q.label} <span className="tabular">({dpi} DPI)</span>
        </p>
      )}

      <Slider label="Size" min={0.05} max={1.5} step={0.01} value={layer.scale} format={(v) => `${(v * placement.inches[0]).toFixed(1)} in`} onChange={(scale) => set({ scale })} />
      <Slider label="Rotation" min={-180} max={180} step={1} value={layer.rotation} format={(v) => `${v}°`} onChange={(rotation) => set({ rotation })} />
      <Slider label="Left to right" min={0} max={1} step={0.005} value={layer.x} format={(v) => `${Math.round(v * 100)}%`} onChange={(x) => set({ x })} />
      <Slider label="Top to bottom" min={0} max={1} step={0.005} value={layer.y} format={(v) => `${Math.round(v * 100)}%`} onChange={(y) => set({ y })} />

      {Object.keys(product.placements).length > 1 && (
        <label className="panel-section">
          <span className="field-label">Print area</span>
          <select className="input" value={layer.placement} onChange={(e) => set({ placement: e.target.value })}>
            {Object.entries(product.placements).map(([id, p]) => (
              <option key={id} value={id}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
      )}

      <div className="tool-row">
        <Button icon="center" onClick={() => set({ x: 0.5 })}>
          Center
        </Button>
        <Button icon="copy" onClick={() => duplicateLayer(layer.id)}>
          Duplicate
        </Button>
        <Button icon="trash" onClick={() => removeLayer(layer.id)}>
          Delete
        </Button>
      </div>
    </section>
  )
}

const LayersPanel = () => {
  const snap = useSnapshot(state)
  const product = Products[snap.model]
  const design = snap.designs[snap.model]
  const selected = design.layers.find((l) => l.id === snap.selectedLayerId)
  const layers = [...design.layers].reverse()

  if (!layers.length && !design.pattern) {
    return (
      <p className="empty">
        Nothing printed yet. Add an image{AI_ENABLED ? ', some text or an AI design' : ' or some text'}, then drag it on
        the {product.label.toLowerCase()} to place it.
      </p>
    )
  }

  return (
    <>
      <ul className="layer-list" aria-label="Layers, top first">
        {layers.map((layer, i) => (
          <li key={layer.id}>
            <div className="layer-row" aria-current={layer.id === snap.selectedLayerId}>
              <button type="button" className="layer-main" onClick={() => selectLayer(layer.id === snap.selectedLayerId ? null : layer.id)}>
                {layer.type === 'image' ? (
                  <img className="thumb layer-thumb" src={snap.assets[layer.assetId]} alt="" />
                ) : (
                  <span className="thumb layer-thumb text-thumb" style={{ fontFamily: `"${layer.font}"`, color: layer.fill }}>
                    Aa
                  </span>
                )}
                <span className="layer-text">
                  <span className="layer-title">{layer.name}</span>
                  <span className="layer-sub">{product.placements[layer.placement]?.label ?? 'Not on this product'}</span>
                </span>
              </button>
              <Button variant="ghost" icon="up" aria-label="Move up" disabled={i === 0} onClick={() => reorderLayer(layer.id, 1)} />
              <Button variant="ghost" icon="down" aria-label="Move down" disabled={i === layers.length - 1} onClick={() => reorderLayer(layer.id, -1)} />
            </div>
            {layer.id === snap.selectedLayerId && selected && <Inspector layer={selected} product={product} />}
          </li>
        ))}

        {design.pattern && (
          <li>
            <div className="layer-row">
              <div className="layer-main">
                <img className="thumb layer-thumb" src={snap.assets[design.pattern.assetId]} alt="" />
                <span className="layer-text">
                  <span className="layer-title">All-over pattern</span>
                  <span className="layer-sub">Behind everything</span>
                </span>
              </div>
              <Button variant="ghost" icon="trash" aria-label="Remove pattern" onClick={removePattern} />
            </div>
            <section className="inspector">
              <div className="segmented" role="radiogroup" aria-label="Pattern fill">
                {[
                  ['repeat', 'Repeat'],
                  ['fit', 'Fill each panel'],
                ].map(([mode, label]) => (
                  <button key={mode} type="button" role="radio" aria-checked={design.pattern.mode === mode} onClick={() => updatePattern({ mode })}>
                    {label}
                  </button>
                ))}
              </div>
              {design.pattern.mode === 'repeat' && (
                <Slider label="Pattern size" min={0.2} max={2.5} step={0.05} value={design.pattern.scale} format={(v) => `${Math.round(v * 100)}%`} onChange={(scale) => updatePattern({ scale }, 'pattern:scale')} />
              )}
            </section>
          </li>
        )}
      </ul>
      <p className="field-hint">
        <Icon name="rotate" size={14} /> Drag prints directly on the model. Arrow keys nudge, Delete removes.
      </p>
    </>
  )
}

export default LayersPanel
