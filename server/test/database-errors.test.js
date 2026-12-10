import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'

import { createTestDatabase, startApp } from './helpers.js'

// What the visitor and the health check see when the database is wrong or down.
// The first case needs no server at all: nothing listens on port 1.
describe('when PostgreSQL cannot be reached', () => {
  let app
  before(async () => {
    app = await startApp({ DATABASE_URL: 'postgres://inkspin:unused@127.0.0.1:1/inkspin' })
  })
  after(() => app.close())

  it('says so on sign-up, without a stack trace', async () => {
    const res = await app.call('POST', '/api/auth/register', { ip: '192.0.2.60', body: { name: 'A', email: 'a@example.com', password: 'password123' } })
    assert.equal(res.status, 503)
    assert.match(res.body.error, /Can’t reach the database.*DATABASE_URL/)
  })

  it('reports the same problem in the health check', async () => {
    const health = await app.call('GET', '/api/health')
    assert.equal(health.status, 503)
    assert.match(health.body.error, /DATABASE_URL/)
  })
})

// A real server, but a database name that was never created.
describe('when the database named in DATABASE_URL does not exist', { skip: !process.env.TEST_DATABASE_URL && 'set TEST_DATABASE_URL to run this' }, () => {
  let app
  before(async () => {
    const admin = new URL(process.env.TEST_DATABASE_URL.trim())
    admin.pathname = '/inkspin_missing_database_for_tests'
    app = await startApp({ DATABASE_URL: admin.toString() })
  })
  after(() => app.close())

  it('says the database does not exist', async () => {
    const res = await app.call('POST', '/api/auth/register', { ip: '192.0.2.61', body: { name: 'B', email: 'b@example.com', password: 'password123' } })
    assert.equal(res.status, 503)
    assert.match(res.body.error, /doesn’t exist/)
  })
})
