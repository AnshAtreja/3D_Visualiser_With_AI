import { proxy, ref } from 'valtio'

import { Products, firstPlacement } from '../config/products'

export const makeDesign = (product) => ({
  color: product.defaultColor,
  // { id, type: 'image' | 'text', placement, x, y, scale, rotation, name,
  //   assetId (image) | text, font, weight, fill (text) }
  layers: [],
  // { assetId, mode: 'repeat' | 'fit', scale } or null
  pattern: null,
})

const state = proxy({
  current: 'home', // 'home' | 'customizer'
  model: 'tshirt',
  designs: Object.fromEntries(Object.values(Products).map((p) => [p.id, makeDesign(p)])),
  // Image data URLs by id. Wrapped in ref() so big strings aren't tracked.
  assets: ref({}),
  activePlacement: firstPlacement(Products.tshirt),
  selectedLayerId: null,
  showGuides: true,
  knockoutBackground: true,
  // Recent AI images: { id, assetId, type, prompt }
  generated: [],
  // Saved copy of each product's design in the account: { id, name }
  cloud: {},
  // Bumped to make the canvas redraw (e.g. after an asset loads).
  revision: 0,
  historyVersion: 0,
})

export const currentProduct = () => Products[state.model]
export const currentDesign = () => state.designs[state.model]

export default state
