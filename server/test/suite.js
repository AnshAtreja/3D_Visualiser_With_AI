import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { it } from 'node:test'

import jwt from 'jsonwebtoken'

import { SECRET, sampleDesign } from './helpers.js'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const PASSWORD = 'correct horse 42'

// Account and saved-design tests, run once per storage back end.
// `app()` returns the running app from helpers.startApp. Tests share state
// and run in order.
export function accountAndDesignTests(app, { storage }) {
  const call = (...args) => app().call(...args)
  let alice
  let bob
  let designId

  it('reports which storage it uses', async () => {
    const res = await call('GET', '/')
    assert.equal(res.status, 200)
    assert.equal(res.body.storage, storage)
  })

  it('creates an account and returns a token but never the password hash', async () => {
    const res = await call('POST', '/api/auth/register', { body: { name: ' Alice ', email: ' Alice@Example.com ', password: PASSWORD } })
    assert.equal(res.status, 201)
    assert.equal(typeof res.body.token, 'string')
    assert.match(res.body.user.id, UUID)
    assert.equal(res.body.user.name, 'Alice')
    assert.equal(res.body.user.email, 'alice@example.com')
    assert.deepEqual(Object.keys(res.body.user).sort(), ['createdAt', 'email', 'id', 'name'])
    alice = res.body
  })

  it('refuses a second account with the same email in any letter case', async () => {
    const res = await call('POST', '/api/auth/register', { body: { name: 'Al', email: 'ALICE@example.com', password: PASSWORD } })
    assert.equal(res.status, 409)
    assert.match(res.body.error, /already exists/)
  })

  it('checks sign-up details', async () => {
    const cases = [
      [{ name: 'A', email: 'not-an-email', password: PASSWORD }, /valid email/],
      [{ name: 'A', email: 'a@example.com', password: 'short' }, /at least 8/],
      [{ name: '  ', email: 'a@example.com', password: PASSWORD }, /Name can’t be empty/],
    ]
    for (const [body, message] of cases) {
      const res = await call('POST', '/api/auth/register', { body })
      assert.equal(res.status, 400)
      assert.match(res.body.error, message)
    }
  })

  it('signs in with the right password only, with the same answer for an unknown email', async () => {
    const wrong = await call('POST', '/api/auth/login', { body: { email: 'alice@example.com', password: 'wrong password' } })
    const unknown = await call('POST', '/api/auth/login', { body: { email: 'nobody@example.com', password: PASSWORD } })
    assert.equal(wrong.status, 401)
    assert.equal(unknown.status, 401)
    assert.equal(wrong.body.error, unknown.body.error)

    const ok = await call('POST', '/api/auth/login', { body: { email: 'ALICE@example.com', password: PASSWORD } })
    assert.equal(ok.status, 200)
    assert.equal(ok.body.user.id, alice.user.id)
  })

  it('returns the signed-in user and rejects missing, forged, expired and orphaned tokens', async () => {
    const me = await call('GET', '/api/auth/me', { token: alice.token })
    assert.equal(me.status, 200)
    assert.equal(me.body.user.email, 'alice@example.com')

    const unsigned = `${Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url')}.${Buffer.from(`{"sub":"${alice.user.id}"}`).toString('base64url')}.`
    const bad = {
      missing: undefined,
      garbage: 'not-a-token',
      'other secret': jwt.sign({}, 'some other secret', { subject: alice.user.id }),
      'alg none': unsigned,
      expired: jwt.sign({ exp: Math.floor(Date.now() / 1000) - 60 }, SECRET, { subject: alice.user.id }),
    }
    for (const [label, token] of Object.entries(bad)) {
      const res = await call('GET', '/api/auth/me', { token })
      assert.equal(res.status, 401, label)
    }

    const orphan = jwt.sign({}, SECRET, { subject: crypto.randomUUID(), expiresIn: '1h' })
    const res = await call('GET', '/api/auth/me', { token: orphan })
    assert.equal(res.status, 401)
    assert.match(res.body.error, /no longer exists/)
  })

  it('requires a sign-in for every design route', async () => {
    for (const [method, url] of [
      ['GET', '/api/designs'],
      ['POST', '/api/designs'],
      ['GET', `/api/designs/${crypto.randomUUID()}`],
      ['PUT', `/api/designs/${crypto.randomUUID()}`],
      ['DELETE', `/api/designs/${crypto.randomUUID()}`],
      ['POST', `/api/designs/${crypto.randomUUID()}/share`],
      ['DELETE', `/api/designs/${crypto.randomUUID()}/share`],
    ]) {
      const res = await call(method, url, { body: (method === 'POST' || method === 'PUT') && !url.endsWith('/share') ? sampleDesign() : undefined })
      assert.equal(res.status, 401, `${method} ${url}`)
    }
  })

  it('saves, lists, opens and renames a design', async () => {
    const created = await call('POST', '/api/designs', { token: alice.token, body: sampleDesign() })
    assert.equal(created.status, 201)
    assert.match(created.body.design.id, UUID)
    assert.equal(created.body.design.name, 'Club tee')
    assert.deepEqual(created.body.design.data, { ...sampleDesign().data, pattern: null })
    designId = created.body.design.id

    const list = await call('GET', '/api/designs', { token: alice.token })
    assert.equal(list.status, 200)
    assert.equal(list.body.designs.length, 1)
    assert.equal(list.body.designs[0].id, designId)
    assert.equal(list.body.designs[0].thumbnail, sampleDesign().thumbnail)
    assert.equal(list.body.designs[0].data, undefined, 'the list leaves out the full design')

    const opened = await call('GET', `/api/designs/${designId}`, { token: alice.token })
    assert.equal(opened.status, 200)
    assert.equal(opened.body.design.data.assets.a1, sampleDesign().data.assets.a1)

    const renamed = await call('PUT', `/api/designs/${designId}`, { token: alice.token, body: { name: 'Club tee v2' } })
    assert.equal(renamed.status, 200)
    assert.equal(renamed.body.design.name, 'Club tee v2')
    assert.equal(renamed.body.design.product, 'tshirt')
    assert.ok(renamed.body.design.updatedAt >= created.body.design.updatedAt)

    const recoloured = await call('PUT', `/api/designs/${designId}`, {
      token: alice.token,
      body: { data: { ...sampleDesign().data, color: '#000000' } },
    })
    assert.equal(recoloured.body.design.data.color, '#000000')
    assert.equal(recoloured.body.design.name, 'Club tee v2')
  })

  it('checks design data', async () => {
    const base = sampleDesign()
    const cases = [
      [{ ...base, name: '' }, /Design name/],
      [{ ...base, product: 'hat' }, /Product must be/],
      [{ ...base, data: { ...base.data, color: 'red' } }, /hex colour/],
      [{ ...base, data: { ...base.data, layers: [{ type: 'video' }] } }, /image or text/],
      [{ ...base, data: { ...base.data, layers: Array.from({ length: 61 }, () => ({ type: 'text' })) } }, /at most 60/],
      [{ ...base, data: { ...base.data, assets: { a1: 'https://example.com/a.png' } } }, /data URLs/],
      [{ ...base, thumbnail: 'javascript:alert(1)' }, /preview image/],
      [{ ...base, thumbnail: `data:image/jpeg;base64,${'A'.repeat(300_001)}` }, /preview image/],
    ]
    for (const [body, message] of cases) {
      const res = await call('POST', '/api/designs', { token: alice.token, body })
      assert.equal(res.status, 400, String(message))
      assert.match(res.body.error, message)
    }
  })

  it("keeps one user's designs hidden from another", async () => {
    const res = await call('POST', '/api/auth/register', { body: { name: 'Bob', email: 'bob@example.com', password: PASSWORD } })
    assert.equal(res.status, 201)
    bob = res.body

    assert.deepEqual((await call('GET', '/api/designs', { token: bob.token })).body.designs, [])
    assert.equal((await call('GET', `/api/designs/${designId}`, { token: bob.token })).status, 404)
    assert.equal((await call('PUT', `/api/designs/${designId}`, { token: bob.token, body: { name: 'Mine now' } })).status, 404)
    assert.equal((await call('DELETE', `/api/designs/${designId}`, { token: bob.token })).status, 404)

    const still = await call('GET', `/api/designs/${designId}`, { token: alice.token })
    assert.equal(still.status, 200)
    assert.equal(still.body.design.name, 'Club tee v2')
  })

  it('answers 404 for a design id that is not a UUID', async () => {
    for (const id of ['nope', '1', `${designId}x`]) {
      const res = await call('GET', `/api/designs/${id}`, { token: alice.token })
      assert.equal(res.status, 404, id)
    }
  })

  let shareId

  it('shares a design by read-only link, shows its latest version, and turns the link off', async () => {
    assert.equal((await call('POST', `/api/designs/${designId}/share`, { token: bob.token })).status, 404, "bob can't share alice's design")

    const shared = await call('POST', `/api/designs/${designId}/share`, { token: alice.token })
    assert.equal(shared.status, 200)
    assert.match(shared.body.shareId, UUID)
    shareId = shared.body.shareId
    assert.equal((await call('POST', `/api/designs/${designId}/share`, { token: alice.token })).body.shareId, shareId, 'sharing twice keeps one link')
    assert.equal((await call('GET', '/api/designs', { token: alice.token })).body.designs[0].shareId, shareId)

    const view = await call('GET', `/api/shared/${shareId}`)
    assert.equal(view.status, 200)
    assert.deepEqual(Object.keys(view.body.design).sort(), ['data', 'name', 'product', 'thumbnail', 'updatedAt'], 'no id, owner or email')
    assert.equal(view.body.design.name, 'Club tee v2')
    assert.equal(view.body.design.data.assets.a1, sampleDesign().data.assets.a1)

    await call('PUT', `/api/designs/${designId}`, { token: alice.token, body: { name: 'Club tee v3' } })
    assert.equal((await call('GET', `/api/shared/${shareId}`)).body.design.name, 'Club tee v3', 'the link shows the latest save')

    for (const bad of ['not-a-uuid', crypto.randomUUID()]) assert.equal((await call('GET', `/api/shared/${bad}`)).status, 404, bad)

    assert.equal((await call('DELETE', `/api/designs/${designId}/share`, { token: alice.token })).status, 204)
    assert.equal((await call('GET', `/api/shared/${shareId}`)).status, 404, 'the old link stops working')
    assert.equal((await call('GET', '/api/designs', { token: alice.token })).body.designs[0].shareId, null)

    const again = await call('POST', `/api/designs/${designId}/share`, { token: alice.token })
    assert.notEqual(again.body.shareId, shareId, 'sharing again makes a new link')
    shareId = again.body.shareId
  })

  it('deletes a design', async () => {
    const res = await call('DELETE', `/api/designs/${designId}`, { token: alice.token })
    assert.equal(res.status, 204)
    assert.equal((await call('GET', `/api/designs/${designId}`, { token: alice.token })).status, 404)
    assert.equal((await call('DELETE', `/api/designs/${designId}`, { token: alice.token })).status, 404)
    assert.deepEqual((await call('GET', '/api/designs', { token: alice.token })).body.designs, [])
    assert.equal((await call('GET', `/api/shared/${shareId}`)).status, 404, "a deleted design's link stops working")
  })

  it('keeps every design sent at the same moment', async () => {
    const results = await Promise.all(
      Array.from({ length: 8 }, (_, i) => call('POST', '/api/designs', { token: bob.token, body: sampleDesign({ name: `Batch ${i}` }) })),
    )
    assert.ok(results.every((r) => r.status === 201))
    const list = await call('GET', '/api/designs', { token: bob.token })
    assert.equal(list.body.designs.length, 8)
    assert.equal(new Set(list.body.designs.map((d) => d.id)).size, 8)
  })

  it('stops a user at 50 saved designs', async () => {
    for (let i = 8; i < 50; i++) {
      const res = await call('POST', '/api/designs', { token: bob.token, body: sampleDesign({ name: `More ${i}`, thumbnail: null }) })
      assert.equal(res.status, 201)
    }
    const res = await call('POST', '/api/designs', { token: bob.token, body: sampleDesign({ name: 'One too many' }) })
    assert.equal(res.status, 409)
    assert.match(res.body.error, /50 designs/)
  })

  it('only lets signed-in users ask for AI images', async () => {
    const status = await call('GET', '/api/img/status')
    assert.equal(status.status, 200)
    assert.equal(status.body.needsLogin, true)
    assert.equal((await call('POST', '/api/img/generate', { body: { prompt: 'a fox' } })).status, 401)
    const empty = await call('POST', '/api/img/generate', { token: alice.token, body: { prompt: '   ' } })
    assert.equal(empty.status, 400)
  })

  it('limits each user to a number of AI images an hour', async () => {
    for (let i = 0; i < 5; i++) assert.equal((await call('POST', '/api/img/generate', { token: bob.token, body: { prompt: '' } })).status, 400)
    const blocked = await call('POST', '/api/img/generate', { token: bob.token, body: { prompt: 'a fox' } })
    assert.equal(blocked.status, 429)
    assert.match(blocked.body.error, /5 images an hour/)
    assert.equal((await call('POST', '/api/img/generate', { token: alice.token, body: { prompt: '' } })).status, 400, 'other users are not affected')
  })

  it('sends security headers and answers a health check', async () => {
    const res = await call('GET', '/api/health')
    assert.equal(res.status, 200)
    assert.deepEqual(res.body, { ok: true, storage, ai: false })
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff')
    assert.equal(res.headers.get('x-frame-options'), 'SAMEORIGIN')
    assert.ok(res.headers.get('strict-transport-security'))
    assert.equal(res.headers.get('x-powered-by'), null)
  })

  it('changes the password only with the current one', async () => {
    const ip = '198.51.100.20'
    const carol = (await call('POST', '/api/auth/register', { ip, body: { name: 'Carol', email: 'carol@example.com', password: PASSWORD } })).body
    const change = (body) => call('PUT', '/api/auth/password', { ip, token: carol.token, body })

    const wrong = await change({ currentPassword: 'not my password', newPassword: 'brand new pass 1' })
    assert.equal(wrong.status, 400, 'a wrong password is not 401, which the app reads as signed out')
    assert.match(wrong.body.error, /current password is incorrect/)
    assert.equal((await change({ currentPassword: PASSWORD, newPassword: 'short' })).status, 400)
    assert.equal((await change({ currentPassword: PASSWORD, newPassword: PASSWORD })).status, 400)
    assert.equal((await call('PUT', '/api/auth/password', { ip, body: { currentPassword: PASSWORD, newPassword: 'brand new pass 1' } })).status, 401)
    assert.equal((await change({ currentPassword: PASSWORD, newPassword: 'brand new pass 1' })).status, 204)

    assert.equal((await call('POST', '/api/auth/login', { ip, body: { email: 'carol@example.com', password: PASSWORD } })).status, 401)
    assert.equal((await call('POST', '/api/auth/login', { ip, body: { email: 'carol@example.com', password: 'brand new pass 1' } })).status, 200)
  })

  it('deletes an account with its designs and share links after the password is confirmed', async () => {
    const ip = '198.51.100.21'
    const carol = (await call('POST', '/api/auth/login', { ip, body: { email: 'carol@example.com', password: 'brand new pass 1' } })).body
    const saved = (await call('POST', '/api/designs', { token: carol.token, body: sampleDesign({ name: 'Carol tee' }) })).body.design
    const link = (await call('POST', `/api/designs/${saved.id}/share`, { token: carol.token })).body.shareId

    assert.equal((await call('DELETE', '/api/auth/me', { ip, token: carol.token, body: { password: 'wrong password' } })).status, 400)
    assert.equal((await call('DELETE', '/api/auth/me', { ip, token: carol.token })).status, 400)
    assert.equal((await call('GET', '/api/auth/me', { token: carol.token })).status, 200, 'the account is kept')

    assert.equal((await call('DELETE', '/api/auth/me', { ip, token: carol.token, body: { password: 'brand new pass 1' } })).status, 204)
    assert.equal((await call('GET', '/api/auth/me', { token: carol.token })).status, 401)
    assert.equal((await call('GET', `/api/designs/${saved.id}`, { token: carol.token })).status, 404)
    assert.equal((await call('GET', `/api/shared/${link}`)).status, 404)
    assert.equal((await call('POST', '/api/auth/login', { ip, body: { email: 'carol@example.com', password: 'brand new pass 1' } })).status, 401)
  })

  it('rejects broken JSON, oversized requests and unknown routes', async () => {
    const broken = await call('POST', '/api/auth/login', { raw: '{"email":' , ip: '198.51.100.1' })
    assert.equal(broken.status, 400)
    assert.match(broken.body.error, /valid JSON/)

    const huge = await call('POST', '/api/designs', { token: alice.token, raw: JSON.stringify({ name: 'x'.repeat(16 * 1024 * 1024) }) })
    assert.equal(huge.status, 413)

    const unknown = await call('GET', '/api/nothing-here')
    assert.equal(unknown.status, 404)
  })

  it('limits sign-in attempts to 20 per 15 minutes per address', async () => {
    const ip = '203.0.113.9'
    for (let i = 0; i < 20; i++) {
      const res = await call('POST', '/api/auth/login', { ip, body: { email: 'alice@example.com', password: 'guess number ' + i } })
      assert.equal(res.status, 401, `attempt ${i + 1}`)
    }
    const blocked = await call('POST', '/api/auth/login', { ip, body: { email: 'alice@example.com', password: PASSWORD } })
    assert.equal(blocked.status, 429)
    assert.match(blocked.body.error, /Too many attempts/)

    const otherVisitor = await call('POST', '/api/auth/login', { ip: '203.0.113.10', body: { email: 'alice@example.com', password: PASSWORD } })
    assert.equal(otherVisitor.status, 200)
  })
}
