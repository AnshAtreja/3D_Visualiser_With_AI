import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import { after, before, describe, it } from 'node:test'

import { startApp } from './helpers.js'
import { accountAndDesignTests } from './suite.js'
import { workspaceTests } from './workspaces-suite.js'

describe('accounts and designs in the JSON file', () => {
  let app
  before(async () => {
    app = await startApp()
  })
  after(() => app.close())

  accountAndDesignTests(() => app, { storage: 'json-file' })

  it('writes db.json with bcrypt hashes and never a password', async () => {
    const text = await fs.readFile(path.join(app.dataDir, 'db.json'), 'utf8')
    const db = JSON.parse(text)
    assert.equal(db.users.length, 2)
    for (const user of db.users) assert.match(user.passwordHash, /^\$2[aby]\$10\$/)
    assert.ok(!text.includes('correct horse 42'))
    assert.equal(db.designs.length, 51, "bob's 50 and alice's design, which is in the trash")
    const leftovers = (await fs.readdir(app.dataDir)).filter((f) => f.endsWith('.tmp'))
    assert.deepEqual(leftovers, [], 'no half-written temp files')
  })

  workspaceTests(() => app, { storage: 'json-file' })
})
