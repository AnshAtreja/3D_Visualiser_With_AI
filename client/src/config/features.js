// Feature switches, read from client/.env at build time.

const isOff = (value) => ['false', '0', 'off', 'no'].includes(String(value ?? '').trim().toLowerCase())

// AI image generation. On unless VITE_ENABLE_AI is false, 0, off or no.
// When off, the AI tab is hidden and the app never calls the image server.
export const AI_ENABLED = !isOff(import.meta.env.VITE_ENABLE_AI)

// Sign-in and saved designs. On unless VITE_ENABLE_ACCOUNTS is false, 0, off
// or no. Both need the server; with both off the app runs on its own.
export const ACCOUNTS_ENABLED = !isOff(import.meta.env.VITE_ENABLE_ACCOUNTS)
