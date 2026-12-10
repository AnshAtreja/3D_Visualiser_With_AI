import { useSnapshot } from 'valtio'

import { account, openDialog } from '../store/account'
import { ProductList } from '../config/products'
import { ACCOUNTS_ENABLED, AI_ENABLED } from '../config/features'
import { Button, Icon, Logo } from '../components'

const STEPS = [
  ['Pick a product', 'T-shirt, cap, mug, tote bag or gift box, in any color you like.'],
  [
    'Put your art on it',
    AI_ENABLED
      ? 'Upload an image, write some text, or describe a picture and let AI draw it. Then drag it into place.'
      : 'Upload an image or write some text, then drag it into place on the model.',
  ],
  ['Take it to print', 'Check it from every side, then download what your printer needs.'],
]

const EXPORTS = [
  ['file', 'Print files', 'A transparent PNG at 300 DPI for each print area, at its real size.'],
  ['image', 'Mockup', 'A picture of the view on screen, ready for a poster or a group chat.'],
  ['video', '360° video', 'A short turntable clip that shows every side.'],
]

const TEAM = [
  ['grid', 'Shared workspaces', 'Invite people to edit, or just to look and comment.'],
  ['palette', 'Brand kits', 'Keep the club’s logo, colors and fonts in one place.'],
  ['link', 'Share links', 'Send a read-only copy to anyone, with an end date if you like.'],
  ['history', 'History and trash', 'Go back to an earlier save, or bring back a deleted design.'],
]

// Pixels per inch in the print-size drawings, the same for every product so
// the areas can be compared.
const SCALE = 8

// One entry per distinct size: "Front, Back — 12 × 16 in".
function printSizes(product) {
  const sizes = new Map()
  for (const placement of Object.values(product.placements)) {
    const key = placement.inches.join(' × ')
    const entry = sizes.get(key) ?? { key, inches: placement.inches, names: [] }
    entry.names.push(placement.label)
    sizes.set(key, entry)
  }
  return [...sizes.values()]
}

const HomeSections = ({ onStart }) => {
  const acct = useSnapshot(account)
  const signedIn = acct.status === 'signed-in'

  return (
    <>
      <section className="home-section" aria-labelledby="steps-title">
        <h2 id="steps-title" className="section-title">
          From idea to print in three steps
        </h2>
        <ol className="steps">
          {STEPS.map(([title, text], i) => (
            <li key={title}>
              <span className="step-number" aria-hidden="true">
                {i + 1}
              </span>
              <h3>{title}</h3>
              <p>{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="home-section" aria-labelledby="sizes-title">
        <h2 id="sizes-title" className="section-title">
          Know how big it prints
        </h2>
        <p className="section-lede">Every print area, drawn to the same scale. The designer warns you when an image is too small to print sharply.</p>
        <ul className="product-cards">
          {ProductList.map((product) => (
            <li key={product.id} className="product-card" style={{ '--tint': product.defaultColor }}>
              <div className="print-sheet" aria-hidden="true">
                {printSizes(product).map(({ key, inches: [w, h] }) => (
                  <span key={key} className="print-area" style={{ width: w * SCALE, height: h * SCALE }} />
                ))}
              </div>
              <div className="product-card-body">
                <h3>
                  <Icon name={product.icon} />
                  {product.label}
                </h3>
                <dl>
                  {printSizes(product).map(({ key, names }) => (
                    <div key={key}>
                      <dt>{names.join(', ')}</dt>
                      <dd className="tabular">{key} in</dd>
                    </div>
                  ))}
                </dl>
                <Button variant="secondary" block onClick={() => onStart(product.id)}>
                  Design a {product.label.toLowerCase()}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="home-section" aria-labelledby="export-title">
        <h2 id="export-title" className="section-title">
          What you walk away with
        </h2>
        <ul className="feature-row">
          {EXPORTS.map(([icon, title, text]) => (
            <li key={title}>
              <Icon name={icon} size={28} />
              <h3>{title}</h3>
              <p>{text}</p>
            </li>
          ))}
        </ul>
        <p className="section-lede">No account needed: your work is kept in this browser as you go.</p>
      </section>

      {ACCOUNTS_ENABLED && (
        <section className="home-section home-team" aria-labelledby="team-title">
          <div className="home-team-intro">
            <h2 id="team-title" className="section-title">
              Making merch for a club?
            </h2>
            <p>Save designs to your account and work on them together.</p>
            <Button variant="secondary" size="large" onClick={() => openDialog(signedIn ? 'designs' : 'signup')}>
              {signedIn ? 'Open my designs' : 'Create an account'}
            </Button>
          </div>
          <ul className="team-list">
            {TEAM.map(([icon, title, text]) => (
              <li key={title}>
                <Icon name={icon} size={24} />
                <h3>{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <footer className="home-footer">
        <h2 className="section-title">Make your first one</h2>
        <Button variant="primary" size="large" onClick={() => onStart()}>
          Start designing
        </Button>
        <Logo />
      </footer>
    </>
  )
}

export default HomeSections
