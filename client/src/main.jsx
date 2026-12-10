import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css'
import { loadSaved, startAutosave } from './store/persist'
import { AI_ENABLED } from './config/features'
import { initAccount } from './store/account'
import { openSharedFromUrl } from './store/cloud'
import { ACCOUNTS_ENABLED } from './config/features'

if (!AI_ENABLED) document.title = 'Inkspin: design merch in 3D'

// Restore the last design (quickly, or start fresh), then render.
Promise.race([loadSaved(), new Promise((r) => setTimeout(r, 1500))]).then(() => {
  startAutosave()
  initAccount()
  if (ACCOUNTS_ENABLED) openSharedFromUrl()
  ReactDOM.createRoot(document.getElementById('root')).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  )
})
