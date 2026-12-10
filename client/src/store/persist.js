import { subscribe } from 'valtio'

import state from './index'
import { Products } from '../config/products'

// Keeps the designs (and their images) in IndexedDB so work survives a reload.
const DB = 'visualizer'
const STORE = 'kv'
const KEY = 'design-v2'

const open = () =>
  new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })

const run = async (mode, fn) => {
  const db = await open()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode)
    const req = fn(tx.objectStore(STORE))
    tx.oncomplete = () => resolve(req?.result)
    tx.onerror = () => reject(tx.error)
  })
}

export async function loadSaved() {
  try {
    const saved = await run('readonly', (s) => s.get(KEY))
    if (!saved) return
    for (const id of Object.keys(Products)) {
      if (saved.designs?.[id]) state.designs[id] = saved.designs[id]
    }
    Object.assign(state.assets, saved.assets ?? {})
    state.generated = saved.generated ?? []
    state.cloud = saved.cloud ?? {}
    if (Products[saved.model]) state.model = saved.model
  } catch (err) {
    console.warn('Could not load the saved design', err)
  }
}

export function startAutosave() {
  let timer
  return subscribe(state, () => {
    clearTimeout(timer)
    timer = setTimeout(() => {
      // Only keep images that a design still uses.
      const used = new Set()
      Object.values(state.designs).forEach((d) => {
        d.layers.forEach((l) => l.assetId && used.add(l.assetId))
        if (d.pattern) used.add(d.pattern.assetId)
      })
      state.generated.forEach((g) => used.add(g.assetId))
      const assets = Object.fromEntries(Object.entries(state.assets).filter(([id]) => used.has(id)))
      const data = JSON.parse(JSON.stringify({ designs: state.designs, generated: state.generated, model: state.model, cloud: state.cloud }))
      run('readwrite', (s) => s.put({ ...data, assets }, KEY)).catch((err) => console.warn('Autosave failed', err))
    }, 800)
  })
}
