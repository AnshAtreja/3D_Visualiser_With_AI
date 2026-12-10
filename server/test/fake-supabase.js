import crypto from 'node:crypto'
import { once } from 'node:events'
import http from 'node:http'

// A small stand-in for Supabase's REST API (PostgREST), covering only the
// queries in store/supabase.js. It is not Supabase: it checks that the
// server builds the queries it means to and reads the rows it gets back.
// `mode` makes it fail the way a misconfigured project does.
export async function startFakeSupabase() {
  const tables = { users: [], designs: [] }
  const requests = []
  const fake = { tables, requests, mode: 'ok' }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://fake')
    let raw = ''
    for await (const chunk of req) raw += chunk
    requests.push({ method: req.method, path: url.pathname, apikey: req.headers.apikey })

    const send = (status, body, headers = {}) => {
      res.writeHead(status, { 'content-type': 'application/json', ...headers })
      res.end(body === undefined ? '' : JSON.stringify(body))
    }

    if (fake.mode === 'bad-key') return send(401, { message: 'Invalid API key', hint: 'Double check your Supabase service_role API key.' })
    const name = url.pathname.match(/^\/rest\/v1\/(\w+)$/)?.[1]
    if (fake.mode === 'no-tables' || !tables[name]) {
      return send(404, { code: 'PGRST205', message: `Could not find the table 'public.${name}' in the schema cache` })
    }
    const table = tables[name]

    const filters = [...url.searchParams].filter(([key]) => !['select', 'order', 'columns', 'limit', 'offset'].includes(key))
    const matches = (row) => filters.every(([key, value]) => value.startsWith('eq.') && String(row[key]) === value.slice(3))
    const columns = (url.searchParams.get('select') ?? '*').split(',').map((c) => c.trim())
    const pick = (row) => (columns.includes('*') ? { ...row } : Object.fromEntries(columns.map((c) => [c, row[c]])))
    const wantsRows = req.method === 'GET' || (req.headers.prefer ?? '').includes('return=representation')

    const reply = (rows, status) => {
      if (!wantsRows) return send(req.method === 'POST' ? 201 : 204)
      const out = rows.map(pick)
      if ((req.headers.accept ?? '').includes('vnd.pgrst.object')) {
        if (out.length !== 1) return send(406, { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned' })
        return send(status, out[0])
      }
      send(status, out)
    }

    const now = new Date().toISOString()
    switch (req.method) {
      case 'HEAD': {
        const n = table.filter(matches).length
        return send(200, undefined, { 'content-range': n ? `0-${n - 1}/${n}` : '*/0' })
      }
      case 'GET': {
        const rows = table.filter(matches)
        const [col, dir] = (url.searchParams.get('order') ?? '').split('.')
        if (col) rows.sort((a, b) => (dir === 'desc' ? -1 : 1) * String(a[col]).localeCompare(String(b[col])))
        return reply(rows, 200)
      }
      case 'POST': {
        const row = JSON.parse(raw)
        if (name === 'users' && table.some((u) => u.email === row.email)) {
          return send(409, { code: '23505', message: 'duplicate key value violates unique constraint "users_email_key"' })
        }
        const saved =
          name === 'users'
            ? { id: crypto.randomUUID(), created_at: now, ...row }
            : { id: crypto.randomUUID(), thumbnail: null, created_at: now, updated_at: now, ...row }
        table.push(saved)
        return reply([saved], 201)
      }
      case 'PATCH': {
        const rows = table.filter(matches)
        for (const row of rows) Object.assign(row, JSON.parse(raw))
        return reply(rows, 200)
      }
      case 'DELETE': {
        const rows = table.filter(matches)
        tables[name] = table.filter((row) => !rows.includes(row))
        // designs.user_id references users.id on delete cascade
        if (name === 'users') tables.designs = tables.designs.filter((d) => !rows.some((u) => u.id === d.user_id))
        return reply(rows, 200)
      }
      default:
        return send(405, { message: 'Method not allowed' })
    }
  })

  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  fake.url = `http://127.0.0.1:${server.address().port}`
  fake.stop = async () => {
    server.closeAllConnections()
    await new Promise((resolve) => server.close(resolve))
  }
  return fake
}
