import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { it, mock } from 'node:test'

import { PIXEL, sampleDesign } from './helpers.js'

const PASSWORD = 'correct horse 42'
const DAY = 24 * 60 * 60 * 1000

// Workspaces, roles, trash, history, templates, share-link expiry, brand kits,
// comments and account handover. Run once per storage back end, after the
// account and design tests (they share the same running app).
export function workspaceTests(app, { storage }) {
  const call = (...args) => app().call(...args)
  const people = {}
  const as = (who, method, url, body) => call(method, url, { token: people[who].token, body })
  let personal
  let club
  let designId

  // Each person gets their own address, so the sign-up limit is never hit.
  async function signUp(key, name, n) {
    const res = await call('POST', '/api/auth/register', { ip: `192.0.2.${n}`, body: { name, email: `${key}@workspaces.example`, password: PASSWORD } })
    assert.equal(res.status, 201)
    people[key] = res.body
  }

  it('signs up the people for the workspace tests', async () => {
    await signUp('ana', 'Ana', 70)
    await signUp('ben', 'Ben', 71)
    await signUp('cy', 'Cy', 72)
    await signUp('dee', 'Dee', 73)
    assert.equal(people.ana.user.email, 'ana@workspaces.example')
  })

  it('gives each user a personal workspace, listed first, and keeps designs there by default', async () => {
    const list = await as('ana', 'GET', '/api/workspaces')
    assert.equal(list.status, 200)
    assert.equal(list.body.workspaces.length, 1)
    assert.equal(list.body.workspaces[0].personal, true)
    assert.equal(list.body.workspaces[0].role, 'owner')
    personal = list.body.workspaces[0].id

    const made = await as('ana', 'POST', '/api/designs', sampleDesign({ name: 'Home tee' }))
    assert.equal(made.body.design.workspaceId, personal)
    const mine = await as('ana', 'GET', '/api/designs')
    assert.equal(mine.body.workspaceId, personal)
    assert.ok(mine.body.designs.some((d) => d.name === 'Home tee'))
  })

  it('creates a shared workspace with its creator as owner, and keeps its designs apart', async () => {
    const res = await as('ana', 'POST', '/api/workspaces', { name: 'Inkspin Club' })
    assert.equal(res.status, 201)
    assert.equal(res.body.workspace.role, 'owner')
    assert.equal(res.body.workspace.personal, false)
    club = res.body.workspace.id

    const made = await as('ana', 'POST', '/api/designs', { workspaceId: club, ...sampleDesign({ name: 'Club tee' }) })
    assert.equal(made.status, 201)
    designId = made.body.design.id
    const inPersonal = await as('ana', 'GET', `/api/designs?workspace=${personal}`)
    assert.ok(!inPersonal.body.designs.some((d) => d.id === designId))
  })

  it('refuses to add someone without an account, and personal workspaces take no members', async () => {
    const nobody = await as('ana', 'POST', `/api/workspaces/${club}/members`, { email: 'nobody@example.com', role: 'editor' })
    assert.equal(nobody.status, 404)
    assert.match(nobody.body.error, /No account uses that email/)

    const personalMember = await as('ana', 'POST', `/api/workspaces/${personal}/members`, { email: 'ben@workspaces.example' })
    assert.equal(personalMember.status, 400)
    assert.match(personalMember.body.error, /personal workspace/)
  })

  it('adds members by email; viewers read and comment but not change designs; outsiders see nothing', async () => {
    const ben = await as('ana', 'POST', `/api/workspaces/${club}/members`, { email: 'ben@workspaces.example', role: 'editor' })
    assert.equal(ben.status, 201)
    assert.ok(ben.body.members.some((m) => m.email === 'ben@workspaces.example' && m.role === 'editor'))
    assert.equal((await as('ana', 'POST', `/api/workspaces/${club}/members`, { email: 'cy@workspaces.example', role: 'viewer' })).status, 201)

    assert.ok((await as('cy', 'GET', '/api/workspaces')).body.workspaces.some((w) => w.id === club && w.role === 'viewer'))
    const seen = await as('cy', 'GET', `/api/designs/${designId}`)
    assert.equal(seen.status, 200)
    assert.equal(seen.body.design.canEdit, false)
    assert.equal((await as('cy', 'PUT', `/api/designs/${designId}`, { name: 'Cy was here' })).status, 403)
    assert.equal((await as('cy', 'POST', '/api/designs', { workspaceId: club, ...sampleDesign() })).status, 403)
    assert.equal((await as('cy', 'POST', `/api/designs/${designId}/share`, {})).status, 403, 'viewers cannot share')

    assert.equal((await as('dee', 'GET', `/api/designs/${designId}`)).status, 404)
    assert.equal((await as('dee', 'GET', `/api/designs?workspace=${club}`)).status, 404)
    assert.equal((await as('dee', 'GET', `/api/workspaces/${club}/members`)).status, 404)

    const renamed = await as('ben', 'PUT', `/api/designs/${designId}`, { name: 'Club tee, reviewed' })
    assert.equal(renamed.status, 200)
    assert.equal(renamed.body.design.name, 'Club tee, reviewed')
  })

  it('lets members comment, and only the author or an owner deletes a comment', async () => {
    const posted = await as('cy', 'POST', `/api/designs/${designId}/comments`, { body: 'Looks good to me' })
    assert.equal(posted.status, 201)
    const benComment = (await as('ben', 'POST', `/api/designs/${designId}/comments`, { body: 'Print the logo bigger' })).body.comment
    const list = await as('ben', 'GET', `/api/designs/${designId}/comments`)
    assert.deepEqual(list.body.comments.map((c) => c.body), ['Looks good to me', 'Print the logo bigger'])
    assert.equal(list.body.comments[0].authorName, 'Cy')

    assert.equal((await as('cy', 'DELETE', `/api/designs/${designId}/comments/${benComment.id}`)).status, 403)
    assert.equal((await as('ana', 'DELETE', `/api/designs/${designId}/comments/${benComment.id}`)).status, 204, 'an owner may delete any comment')
    assert.equal((await as('cy', 'DELETE', `/api/designs/${designId}/comments/${posted.body.comment.id}`)).status, 204, 'an author may delete their own')

    assert.equal((await as('cy', 'POST', `/api/designs/${designId}/comments`, { body: '   ' })).status, 400)
    assert.equal((await as('dee', 'POST', `/api/designs/${designId}/comments`, { body: 'Hi' })).status, 404)
  })

  it('keeps one owner: the last owner cannot be demoted or leave, and owners can hand over', async () => {
    assert.equal((await as('ana', 'PUT', `/api/workspaces/${club}/members/${people.ben.user.id}`, { role: 'owner' })).status, 200)
    assert.equal((await as('ana', 'PUT', `/api/workspaces/${club}/members/${people.ana.user.id}`, { role: 'editor' })).status, 200)

    assert.equal((await as('ben', 'PUT', `/api/workspaces/${club}/members/${people.ben.user.id}`, { role: 'editor' })).status, 400)
    assert.equal((await as('ben', 'DELETE', `/api/workspaces/${club}/members/${people.ben.user.id}`)).status, 400)
    assert.equal((await as('ana', 'DELETE', `/api/workspaces/${club}/members/${people.ben.user.id}`)).status, 403, 'an editor cannot remove the owner')

    assert.equal((await as('ben', 'PUT', `/api/workspaces/${club}/members/${people.ana.user.id}`, { role: 'owner' })).status, 200)
  })

  it('moves a design to the trash, brings it back, and deletes it for good only from the trash', async () => {
    const made = (await as('ana', 'POST', '/api/designs', sampleDesign({ name: 'Scrap' }))).body.design.id
    assert.equal((await as('ana', 'DELETE', `/api/designs/${made}`)).status, 204)
    assert.ok(!(await as('ana', 'GET', '/api/designs')).body.designs.some((d) => d.id === made))
    const trash = await as('ana', 'GET', '/api/designs?view=trash')
    const inTrash = trash.body.designs.find((d) => d.id === made)
    assert.ok(inTrash?.deletedAt, 'listed in the trash with when it was deleted')
    assert.equal((await as('ana', 'GET', `/api/designs/${made}`)).status, 404)

    assert.equal((await as('ana', 'POST', `/api/designs/${made}/restore`)).status, 200)
    assert.ok((await as('ana', 'GET', '/api/designs')).body.designs.some((d) => d.id === made))
    assert.equal((await as('ana', 'POST', `/api/designs/${made}/restore`)).status, 400, 'restoring a design that is not in the trash')

    assert.equal((await as('ana', 'DELETE', `/api/designs/${made}?permanent=true`)).status, 400, 'move it to the trash first')
    assert.equal((await as('ana', 'DELETE', `/api/designs/${made}`)).status, 204)
    assert.equal((await as('ana', 'DELETE', `/api/designs/${made}?permanent=true`)).status, 204)
    assert.equal((await as('ana', 'POST', `/api/designs/${made}/restore`)).status, 404)
    assert.ok(!(await as('ana', 'GET', '/api/designs?view=trash')).body.designs.some((d) => d.id === made))
  })

  it('lists templates apart, and a copy is never a template or shared', async () => {
    const tpl = (await as('ana', 'POST', '/api/designs', sampleDesign({ name: 'Starter mug', product: 'mug', isTemplate: true }))).body.design
    assert.equal(tpl.isTemplate, true)
    assert.ok((await as('ana', 'GET', '/api/designs?view=templates')).body.designs.some((d) => d.id === tpl.id))
    assert.ok(!(await as('ana', 'GET', '/api/designs')).body.designs.some((d) => d.id === tpl.id))

    const copy = await as('ana', 'POST', `/api/designs/${tpl.id}/duplicate`, { workspaceId: club })
    assert.equal(copy.status, 201)
    assert.equal(copy.body.design.name, 'Copy of Starter mug')
    assert.equal(copy.body.design.isTemplate, false)
    assert.equal(copy.body.design.shareId, null)
    assert.equal((await as('ana', 'POST', `/api/designs/${copy.body.design.id}/duplicate`, {})).status, 201, 'the copy goes to the personal workspace by default')

    const byViewer = await as('cy', 'POST', `/api/designs/${copy.body.design.id}/duplicate`, {})
    assert.equal(byViewer.status, 201, 'a viewer may copy a design into their own workspace')
    assert.equal((await as('cy', 'POST', `/api/designs/${copy.body.design.id}/duplicate`, { workspaceId: club })).status, 403, 'but not into one they only view')
    assert.equal((await as('ana', 'GET', '/api/designs?view=nonsense')).status, 400)
  })

  it('keeps earlier versions, restores one, and keeps at most 20', async () => {
    const v = (await as('ana', 'POST', '/api/designs', sampleDesign({ name: 'First' }))).body.design.id
    await as('ana', 'PUT', `/api/designs/${v}`, { name: 'Second' })
    await as('ana', 'PUT', `/api/designs/${v}`, { data: { ...sampleDesign().data, color: '#000000' } })
    const history = (await as('ana', 'GET', `/api/designs/${v}/versions`)).body.versions
    assert.deepEqual(history.map((h) => h.name), ['Second', 'First'], 'newest first, with the names they had')
    assert.equal(history[0].data, undefined, 'the list leaves out the design data')

    const restored = await as('ana', 'POST', `/api/designs/${v}/versions/${history[1].id}/restore`)
    assert.equal(restored.status, 200)
    assert.equal(restored.body.design.name, 'First')
    assert.equal((await as('ana', 'GET', `/api/designs/${v}/versions`)).body.versions.length, 3, 'the state before the restore is kept too')

    for (let i = 0; i < 22; i++) await as('ana', 'PUT', `/api/designs/${v}`, { name: `Round ${i}` })
    assert.equal((await as('ana', 'GET', `/api/designs/${v}/versions`)).body.versions.length, 20)
    assert.equal((await as('ana', 'POST', `/api/designs/${v}/versions/${crypto.randomUUID()}/restore`)).status, 404)
  })

  it('share links can have an end date, be regenerated, and be turned off', async () => {
    const shared = (await as('ana', 'POST', '/api/designs', sampleDesign({ name: 'Link me' }))).body.design.id
    for (const bad of [0, 366, 1.5, 'week']) {
      assert.equal((await as('ana', 'POST', `/api/designs/${shared}/share`, { expiresInDays: bad })).status, 400, String(bad))
    }

    const link = await as('ana', 'POST', `/api/designs/${shared}/share`, { expiresInDays: 7 })
    assert.equal(link.status, 200)
    const ends = new Date(link.body.expiresAt).getTime()
    assert.ok(Math.abs(ends - (Date.now() + 7 * DAY)) < 60_000, 'ends in about a week')
    assert.equal((await call('GET', `/api/shared/${link.body.shareId}`)).status, 200)

    const fresh = await as('ana', 'POST', `/api/designs/${shared}/share/regenerate`)
    assert.notEqual(fresh.body.shareId, link.body.shareId)
    assert.equal(fresh.body.expiresAt, link.body.expiresAt, 'regenerating keeps the end date')
    assert.equal((await call('GET', `/api/shared/${link.body.shareId}`)).status, 404, 'the old link stops working')
    assert.equal((await call('GET', `/api/shared/${fresh.body.shareId}`)).status, 200)
    assert.equal((await as('cy', 'POST', `/api/designs/${shared}/share/regenerate`)).status, 404)

    assert.equal((await as('ana', 'DELETE', `/api/designs/${shared}/share`)).status, 204)
    assert.equal((await as('ana', 'POST', `/api/designs/${shared}/share/regenerate`)).status, 400, 'nothing to regenerate once turned off')
  })

  it('a share link stops working once its end date has passed', async () => {
    const day = (await as('ana', 'POST', '/api/designs', sampleDesign({ name: 'Short link' }))).body.design.id
    const link = await as('ana', 'POST', `/api/designs/${day}/share`, { expiresInDays: 1 })
    assert.equal((await call('GET', `/api/shared/${link.body.shareId}`)).status, 200)

    mock.timers.enable({ apis: ['Date'], now: Date.now() })
    try {
      mock.timers.tick(2 * DAY)
      const gone = await call('GET', `/api/shared/${link.body.shareId}`)
      assert.equal(gone.status, 404)
      assert.match(gone.body.error, /doesn’t work any more/)
    } finally {
      mock.timers.reset()
    }
  })

  it('brand kits hold colours, fonts and a logo for the workspace; viewers only look', async () => {
    const made = await as('ana', 'POST', `/api/workspaces/${club}/brand-kits`, { name: 'Club', colors: ['#1F6FEB'], fonts: ['Inter'], logo: PIXEL })
    assert.equal(made.status, 201)
    assert.equal(made.body.brandKit.hasLogo, true)
    assert.equal(made.body.brandKit.logo, undefined, 'the list leaves the logo out')
    assert.deepEqual(made.body.brandKit.colors, ['#1f6feb'])
    const kit = made.body.brandKit.id

    const list = await as('cy', 'GET', `/api/workspaces/${club}/brand-kits`)
    assert.equal(list.body.brandKits.length, 1)
    const one = await as('cy', 'GET', `/api/workspaces/${club}/brand-kits/${kit}`)
    assert.equal(one.body.brandKit.logo, PIXEL)

    assert.equal((await as('ben', 'PUT', `/api/workspaces/${club}/brand-kits/${kit}`, { colors: ['#000000'] })).body.brandKit.name, 'Club', 'a partial update keeps the name')
    assert.equal((await as('cy', 'POST', `/api/workspaces/${club}/brand-kits`, { name: 'Mine' })).status, 403)
    assert.equal((await as('ben', 'POST', `/api/workspaces/${club}/brand-kits`, { name: 'x', colors: ['red'] })).status, 400)
    assert.equal((await as('ben', 'POST', `/api/workspaces/${club}/brand-kits`, { name: 'x', logo: 'https://example.com/a.png' })).status, 400)
    assert.equal((await as('dee', 'GET', `/api/workspaces/${club}/brand-kits`)).status, 404)

    assert.equal((await as('ana', 'DELETE', `/api/workspaces/${club}/brand-kits/${kit}`)).status, 204)
    assert.equal((await as('ana', 'GET', `/api/workspaces/${club}/brand-kits/${kit}`)).status, 404)
  })

  it('a personal workspace cannot be deleted; a shared one takes its designs with it', async () => {
    assert.equal((await as('ana', 'DELETE', `/api/workspaces/${personal}`)).status, 400)
    const temp = (await as('ana', 'POST', '/api/workspaces', { name: 'Temporary' })).body.workspace.id
    const kept = (await as('ana', 'POST', '/api/designs', { workspaceId: temp, ...sampleDesign({ name: 'Gone soon' }) })).body.design.id
    assert.equal((await as('ana', 'DELETE', `/api/workspaces/${temp}`)).status, 204)
    assert.equal((await as('ana', 'GET', `/api/designs/${kept}`)).status, 404)
    assert.equal((await as('ana', 'GET', `/api/designs?workspace=${temp}`)).status, 404)
  })

  it('deleting an account hands its shared workspace to another member first', async () => {
    await signUp('eve', 'Eve', 74)
    await signUp('fay', 'Fay', 75)
    const handover = (await as('eve', 'POST', '/api/workspaces', { name: 'Handover club' })).body.workspace.id
    await as('eve', 'POST', `/api/workspaces/${handover}/members`, { email: 'fay@workspaces.example', role: 'editor' })
    const kept = (await as('eve', 'POST', '/api/designs', { workspaceId: handover, ...sampleDesign({ name: 'Kept' }) })).body.design.id

    const gone = await call('DELETE', '/api/auth/me', { ip: '192.0.2.74', token: people.eve.token, body: { password: PASSWORD } })
    assert.equal(gone.status, 204)

    const fay2 = await call('POST', '/api/auth/login', { ip: '192.0.2.75', body: { email: 'fay@workspaces.example', password: PASSWORD } })
    const list = await call('GET', '/api/workspaces', { token: fay2.body.token })
    assert.equal(list.body.workspaces.find((w) => w.id === handover)?.role, 'owner')
    const still = await call('GET', `/api/designs/${kept}`, { token: fay2.body.token })
    assert.equal(still.status, 200, "the club's design stays")
    assert.equal(still.body.design.createdBy, undefined, 'the creator is not shown')
  })

  it('answers a workspace id that is not a UUID with 404', async () => {
    for (const id of ['nope', '1']) {
      assert.equal((await as('ana', 'GET', `/api/workspaces/${id}/members`)).status, 404, id)
      assert.equal((await as('ana', 'GET', `/api/designs?workspace=${id}`)).status, 404, id)
    }
    assert.equal((await call('GET', '/api/workspaces')).status, 401)
  })
}
