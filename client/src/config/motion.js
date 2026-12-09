const spring = { type: 'spring', stiffness: 260, damping: 30 }

export const reducedMotion =
  typeof window !== 'undefined' &&
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export const fade = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { duration: 0.35 } },
  exit: { opacity: 0, transition: { duration: 0.2 } },
}

// A full-screen backdrop stops catching clicks as soon as it starts to close.
export const backdrop = {
  initial: { opacity: 0 },
  animate: { opacity: 1, pointerEvents: 'auto', transition: { duration: 0.25 } },
  exit: { opacity: 0, pointerEvents: 'none', transition: { duration: 0.2 } },
}

export const slide = (direction = 'up', distance = 24) => {
  const axis = direction === 'left' || direction === 'right' ? 'x' : 'y'
  const sign = direction === 'left' || direction === 'up' ? 1 : -1
  const offset = reducedMotion ? 0 : sign * distance * (axis === 'x' ? -1 : 1)
  return {
    initial: { opacity: 0, [axis]: offset },
    animate: { opacity: 1, [axis]: 0, transition: spring },
    exit: { opacity: 0, [axis]: offset, transition: { duration: 0.18 } },
  }
}

// One orchestrated entrance for the home page copy.
export const stagger = {
  initial: {},
  animate: { transition: { staggerChildren: 0.07, delayChildren: 0.1 } },
  exit: {},
}

export const rise = {
  initial: { opacity: 0, y: reducedMotion ? 0 : 18 },
  animate: { opacity: 1, y: 0, transition: spring },
  exit: { opacity: 0, transition: { duration: 0.15 } },
}

export const sheet = {
  initial: { x: reducedMotion ? 0 : '100%' },
  animate: { x: 0, transition: { type: 'spring', stiffness: 320, damping: 36 } },
  exit: { x: reducedMotion ? 0 : '100%', transition: { duration: 0.22 } },
}
