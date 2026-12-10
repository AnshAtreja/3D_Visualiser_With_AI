import { useEffect, useState } from 'react'
import { subscribe, useSnapshot } from 'valtio'

import Canvas from './canvas'
import {
  AccountDialog,
  AuthDialog,
  BrandKitsDialog,
  CommentsDialog,
  DesignsDialog,
  HistoryDialog,
  MembersDialog,
  ShareDialog,
  Toast,
} from './components'
import Customizer from './pages/Customizer'
import Home from './pages/Home'
import state from './store'

function App() {
  const snap = useSnapshot(state)
  const [stage, setStage] = useState(null)

  // The product color tints the whole studio through a CSS variable, set
  // outside React so dragging the color picker doesn't re-render the tree.
  useEffect(() => {
    const root = document.documentElement
    const apply = (color) => root.style.setProperty('--product', color)
    apply(state.designs[state.model].color)
    return subscribe(state, () => apply(state.designs[state.model].color))
  }, [])

  return (
    <main className="app" data-view={snap.current}>
      <div className="studio-backdrop" aria-hidden="true" />
      <div className="canvas-layer" ref={setStage}>
        <Canvas stage={stage} />
      </div>
      <Home />
      <Customizer />
      <Toast />
      <AuthDialog />
      <DesignsDialog />
      <ShareDialog />
      <HistoryDialog />
      <CommentsDialog />
      <MembersDialog />
      <BrandKitsDialog />
      <AccountDialog />
    </main>
  )
}

export default App
