import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'

import pg from 'pg'

import { createTestDatabase, startApp } from './helpers.js'
import { accountAndDesignTests } from './suite.js'
import { workspaceTests } from './workspaces-suite.js'

// Needs a PostgreSQL server the tests may create databases on, e.g.
//   TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5432/postgres npm test
// Without it, these tests are skipped and the rest still run.
const ADMIN_URL = process.env.TEST_DATABASE_URL?.trim()

describe('accounts and designs in PostgreSQL', { skip: !ADMIN_URL && 'set TEST_DATABASE_URL to run these' }, () => {
  let database
  let app
  before(async () => {
    database = await createTestDatabase(ADMIN_URL)
    app = await startApp({ DATABASE_URL: database.url })
  })
  after(async () => {
    await app?.close()
    await database?.drop()
  })

  accountAndDesignTests(() => app, { storage: 'postgres' })

  it('creates the tables itself and keeps only bcrypt hashes', async () => {
    const client = new pg.Client({ connectionString: database.url })
    await client.connect()
    try {
      const { rows: users } = await client.query('select password_hash from users')
      assert.equal(users.length, 2)
      for (const user of users) {
        assert.match(user.password_hash, /^\$2[aby]\$10\$/)
      }
      const { rows: [{ n }] } = await client.query('select count(*)::int as n from designs')
      assert.equal(n, 51, "bob's 50 and alice's trashed design; carol's went with her account")
      const { rows: indexes } = await client.query("select indexname from pg_indexes where tablename = 'designs'")
      assert.ok(indexes.some((i) => i.indexname === 'designs_workspace_updated'))
    } finally {
      await client.end()
    }
  })

  workspaceTests(() => app, { storage: 'postgres' })
})
