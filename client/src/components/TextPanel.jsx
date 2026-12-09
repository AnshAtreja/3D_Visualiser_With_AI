import { useState } from 'react'
import { useSnapshot } from 'valtio'

import state from '../store'
import { addTextLayer } from '../store/actions'
import { Fonts, Swatches } from '../config/constants'
import { Products } from '../config/products'
import Button from './Button'

export const FontPicker = ({ value, onChange }) => (
  <div className="font-grid" role="radiogroup" aria-label="Font">
    {Fonts.map((f) => (
      <button
        key={f.family}
        type="button"
        role="radio"
        aria-checked={value === f.family}
        className="font-option"
        style={{ fontFamily: `"${f.family}"`, fontWeight: f.weight }}
        onClick={() => onChange(f)}
      >
        {f.label}
      </button>
    ))}
  </div>
)

export const InkPicker = ({ value, onChange }) => (
  <div className="ink-row">
    {['#1D2433', '#FFFFFF', ...Swatches.map((s) => s.hex)].slice(0, 9).map((hex) => (
      <button
        key={hex}
        type="button"
        className="ink"
        aria-label={hex}
        aria-pressed={value.toUpperCase() === hex}
        style={{ background: hex }}
        onClick={() => onChange(hex)}
      />
    ))}
    <label className="ink ink-custom" title="Custom color">
      <span className="sr-only">Custom color</span>
      <input type="color" value={value} onChange={(e) => onChange(e.target.value.toUpperCase())} />
    </label>
  </div>
)

const TextPanel = ({ onDone }) => {
  const snap = useSnapshot(state)
  const placementLabel = Products[snap.model].placements[snap.activePlacement]?.label.toLowerCase()
  const [text, setText] = useState('')
  const [font, setFont] = useState(Fonts[0])
  const [fill, setFill] = useState('#1D2433')

  const add = () => {
    if (!text.trim()) return
    addTextLayer({ text: text.trim(), font: font.family, weight: font.weight, fill })
    setText('')
    onDone?.()
  }

  return (
    <>
      <section className="panel-section">
        <label htmlFor="text-input" className="field-label">
          Text
        </label>
        <input
          id="text-input"
          className="input"
          placeholder="Class of 2026"
          maxLength={60}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
        />
      </section>
      <section className="panel-section">
        <span className="field-label">Font</span>
        <FontPicker value={font.family} onChange={setFont} />
      </section>
      <section className="panel-section">
        <span className="field-label">Ink</span>
        <InkPicker value={fill} onChange={setFill} />
      </section>
      <Button variant="primary" block disabled={!text.trim()} onClick={add}>
        Add to {placementLabel}
      </Button>
    </>
  )
}

export default TextPanel
