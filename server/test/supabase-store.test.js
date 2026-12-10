import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'

import { startFakeSupabase } from './fake-supabase.js'
import { startApp } from './helpers.js'
import { accountAndDesignTests } from './suite.js'

const KEY = 'test-service-role-key'

describe('accounts and designs in Supabase (fake REST API)', () => {
  let fake
  let app
  before(async () => {
    fake = await startFakeSupabase()
    app = await startApp({ SUPABASE_URL: fake.url, SUPABASE_SERVICE_ROLE_KEY: KEY })
  })
  after(async () => {
    await app.close()
    await fake.stop().catch(() => {})
  })

  accountAndDesignTests(() => app, { storage: 'supabase' })

  it('sends the service key and stores a bcrypt hash in password_hash', () => {
    assert.ok(fake.requests.length > 0)
    assert.ok(fake.requests.every((r) => r.apikey === KEY))
    assert.equal(fake.tables.users.length, 2)
    for (const user of fake.tables.users) {
      assert.match(user.password_hash, /^\$2[aby]\$10\$/)
      assert.equal(user.password, undefined)
    }
    assert.equal(fake.tables.designs.length, 50, "bob's 50; alice deleted hers and carol's went with her account")
  })

  const signUp = () => app.call('POST', '/api/auth/register', { ip: '192.0.2.50', body: { name: 'C', email: 'c@example.com', password: 'password123' } })

  it('says when the tables have not been created', async () => {
    fake.mode = 'no-tables'
    const res = await signUp()
    assert.equal(res.status, 503)
    assert.match(res.body.error, /schema\.sql/)
  })

  it('says when Supabase refuses the key', async () => {
    fake.mode = 'bad-key'
    const res = await signUp()
    assert.equal(res.status, 503)
    assert.match(res.body.error, /SUPABASE_SERVICE_ROLE_KEY/)
  })

  it('says when Supabase cannot be reached, also in the health check', async () => {
    await fake.stop()
    const res = await signUp()
    assert.equal(res.status, 503)
    assert.match(res.body.error, /SUPABASE_URL/)
    const health = await app.call('GET', '/api/health')
    assert.equal(health.status, 503)
    assert.match(health.body.error, /SUPABASE_URL/)
  })
})
