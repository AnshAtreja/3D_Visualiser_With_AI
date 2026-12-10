import { HexColorInput, HexColorPicker } from 'react-colorful'
import { useSnapshot } from 'valtio'

import state from '../store'
import { account } from '../store/account'
import { setColor } from '../store/actions'
import { Swatches } from '../config/constants'
import { getContrastingColor } from '../config/helpers'
import Icon from './Icon'

const ColorPanel = () => {
  const snap = useSnapshot(state)
  const color = snap.designs[snap.model].color
  const current = color.toUpperCase()
  const acct = useSnapshot(account)
  const brand = [...new Set(acct.kits.flatMap((k) => k.colors))]

  return (
    <>
      <section className="panel-section" aria-labelledby="swatch-label">
        <h2 id="swatch-label" className="field-label">
          Product color
        </h2>
        <div className="swatches">
          {Swatches.map((swatch) => {
            const selected = swatch.hex === current
            return (
              <button
                key={swatch.hex}
                type="button"
                className="swatch"
                aria-pressed={selected}
                aria-label={`${swatch.name}, ${swatch.hex}`}
                onClick={() => setColor(swatch.hex)}
              >
                <span className="swatch-chip" style={{ background: swatch.hex }}>
                  {selected && (
                    <Icon name="check" size={18} strokeWidth={2.5} style={{ color: getContrastingColor(swatch.hex) }} />
                  )}
                </span>
                <span className="swatch-name">{swatch.name}</span>
              </button>
            )
          })}
        </div>
      </section>

      {brand.length > 0 && (
        <section className="panel-section" aria-labelledby="brand-color-label">
          <h2 id="brand-color-label" className="field-label">
            Brand colors
          </h2>
          <div className="swatches">
            {brand.map((hex) => (
              <button
                key={hex}
                type="button"
                className="swatch"
                aria-pressed={current === hex.toUpperCase()}
                aria-label={`Brand colour ${hex}`}
                onClick={() => setColor(hex.toUpperCase())}
              >
                <span className="swatch-chip" style={{ background: hex }} />
                <span className="swatch-name tabular">{hex.toUpperCase()}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <section className="panel-section custom-color" aria-labelledby="custom-label">
        <h2 id="custom-label" className="field-label">
          Custom color
        </h2>
        <HexColorPicker color={color} onChange={(hex) => setColor(hex.toUpperCase())} />
        <label className="hex-field">
          <span className="hex-dot" style={{ background: color }} aria-hidden="true" />
          <span className="sr-only">Hex code</span>
          <HexColorInput
            className="input hex-input tabular"
            color={color}
            onChange={(hex) => setColor(hex.toUpperCase())}
            prefixed
          />
        </label>
      </section>
    </>
  )
}

export default ColorPanel
