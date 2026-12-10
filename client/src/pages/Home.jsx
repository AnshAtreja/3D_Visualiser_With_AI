import { useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useSnapshot } from 'valtio'

import state from '../store'
import { ProductList, Products } from '../config/products'
import { Swatches } from '../config/constants'
import { setColor, setProduct } from '../store/actions'
import { fade, reducedMotion, rise, stagger } from '../config/motion'
import { AI_ENABLED } from '../config/features'
import { AccountMenu, Button, Icon, Logo } from '../components'
import useTurnByDrag from '../canvas/useTurnByDrag'
import HomeSections from './HomeSections'

const startDesigning = (product = state.model) => {
  state.current = 'customizer'
  setProduct(product)
}

// The first screen (product, color, start) over the live 3D model, then more
// about the app on a sheet that scrolls up over it.
const HomePage = () => {
  const snap = useSnapshot(state)
  const [turnZone, setTurnZone] = useState(null)
  const [scrolled, setScrolled] = useState(false)
  const more = useRef(null)
  useTurnByDrag(turnZone)

  const color = snap.designs[snap.model].color.toUpperCase()
  const productName = Products[snap.model].label.toLowerCase()

  return (
    <motion.div className="home" onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 12)} {...fade}>
      <header className="topbar home-topbar" data-scrolled={scrolled}>
        <Logo />
        <AccountMenu />
      </header>

      <section className="home-hero" aria-labelledby="home-title">
        <div className="turn-zone" ref={setTurnZone} aria-hidden="true" />

        <div className="home-body">
          <motion.div className="home-copy" variants={stagger} initial="initial" animate="animate" exit="exit">
            <motion.h1 id="home-title" className="display" variants={rise}>
              Design your merch in 3D
            </motion.h1>

            <motion.p className="lede" variants={rise}>
              {AI_ENABLED
                ? 'Pick a product, then add your own artwork, text, or a design AI draws from your words.'
                : 'Pick a product, then add your own artwork and text.'}{' '}
              Export a mockup, a 360° video, or print-ready files.
            </motion.p>

            <motion.fieldset className="product-picker" variants={rise}>
              <legend className="field-label mb-2.5">Product</legend>
              <div className="product-options">
                {ProductList.map((product) => (
                  <label key={product.id} className="product-option">
                    <input
                      type="radio"
                      name="product"
                      value={product.id}
                      checked={snap.model === product.id}
                      onChange={() => setProduct(product.id)}
                    />
                    <Icon name={product.icon} />
                    {product.label}
                  </label>
                ))}
              </div>
            </motion.fieldset>

            <motion.div className="home-colors" role="group" aria-label={`Color of the ${productName}`} variants={rise}>
              {Swatches.map((swatch) => (
                <button
                  key={swatch.hex}
                  type="button"
                  className="home-color"
                  style={{ background: swatch.hex }}
                  aria-label={swatch.name}
                  title={swatch.name}
                  aria-pressed={color === swatch.hex}
                  onClick={() => setColor(swatch.hex)}
                />
              ))}
            </motion.div>

            <motion.div className="home-cta" variants={rise}>
              <Button variant="primary" size="large" onClick={() => startDesigning()}>
                Start designing
              </Button>
              <Button
                variant="ghost"
                size="large"
                icon="down"
                onClick={() => more.current?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth' })}
              >
                How it works
              </Button>
            </motion.div>
          </motion.div>
        </div>

        <p className="drag-hint">
          <Icon name="rotate" size={16} />
          Drag the {productName} to turn it
        </p>
      </section>

      <div ref={more} className="home-more">
        <HomeSections onStart={startDesigning} />
      </div>
    </motion.div>
  )
}

const Home = () => {
  const { current } = useSnapshot(state)
  return <AnimatePresence>{current === 'home' && <HomePage key="home" />}</AnimatePresence>
}

export default Home
