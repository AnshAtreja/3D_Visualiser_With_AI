import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css'
import { loadSaved, startAutosave } from './store/persist'
import { AI_ENABLED } from './config/features'

if (!AI_ENABLED) document.title = '3D Visualizer: design merch in 3D'

// Restore the last design (quickly, or start fresh), then render.
Promise.race([loadSaved(), new Promise((r) => setTimeout(r, 1500))]).then(() => {
  startAutosave()
  ReactDOM.createRoot(document.getElementById('root')).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  )
})
