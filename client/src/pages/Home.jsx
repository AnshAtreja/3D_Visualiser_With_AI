import { AnimatePresence, motion } from 'framer-motion'
import { useSnapshot } from 'valtio'

import state from '../store'
import { ProductList, Products } from '../config/products'
import { setProduct } from '../store/actions'
import { fade, rise, stagger } from '../config/motion'
import { AI_ENABLED } from '../config/features'
import { AccountMenu, Button, Icon, Logo } from '../components'

const Home = () => {
  const snap = useSnapshot(state)

  return (
    <AnimatePresence>
      {snap.current === 'home' && (
        <motion.section key="home" className="overlay" aria-labelledby="home-title" {...fade}>
          <header className="topbar">
            <Logo />
            <AccountMenu />
          </header>

          <div className="home-body passthrough">
            <motion.div className="home-copy interactive" variants={stagger} initial="initial" animate="animate" exit="exit">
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

              <motion.div variants={rise}>
                <Button
                  variant="primary"
                  size="large"
                  onClick={() => {
                    state.current = 'customizer'
                    setProduct(state.model)
                  }}
                >
                  Start designing
                </Button>
              </motion.div>
            </motion.div>
          </div>

          <p className="drag-hint">
            <Icon name="rotate" size={16} />
            Drag the {Products[snap.model].label.toLowerCase()} to turn it
          </p>
        </motion.section>
      )}
    </AnimatePresence>
  )
}

export default Home
