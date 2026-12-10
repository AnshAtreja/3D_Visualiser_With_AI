import app from './app.js'
import { storageLabel } from './store/index.js'
import { resolveProvider } from './providers/index.js'

// Local server. On Vercel, api/index.js serves the same app instead.
const PORT = Number(process.env.PORT) || 8080

app.listen(PORT, () => {
  const { provider, problem } = resolveProvider()
  console.log(`Inkspin API listening on http://localhost:${PORT}`)
  if (provider) console.log(`Generating images with ${provider.label}`)
  else console.warn(problem ?? 'No image service configured yet: copy .env.example to .env and add a key.')
  console.log(`Accounts and saved designs: ${storageLabel()}`)
  if (!process.env.JWT_SECRET) console.warn('JWT_SECRET is not set: sign-ins last until the server restarts.')
})
