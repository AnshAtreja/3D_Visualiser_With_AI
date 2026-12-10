import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css'
import { loadSaved, startAutosave } from './store/persist'
import { AI_ENABLED } from './config/features'
import { initAccount } from './store/account'

if (!AI_ENABLED) document.title = 'Inkspin: design merch in 3D'

// Restore the last design (quickly, or start fresh), then render.
Promise.race([loadSaved(), new Promise((r) => setTimeout(r, 1500))]).then(() => {
  startAutosave()
  initAccount()
  ReactDOM.createRoot(document.getElementById('root')).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  )
})
