import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css'
import { loadSaved, startAutosave } from './store/persist'

// Restore the last design (quickly, or start fresh), then render.
Promise.race([loadSaved(), new Promise((r) => setTimeout(r, 1500))]).then(() => {
  startAutosave()
  ReactDOM.createRoot(document.getElementById('root')).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  )
})
