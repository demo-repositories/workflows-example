import type {Actor} from '@sanity/workflows'
import {createBench, subjectField} from '@sanity/workflows-test'
import {expect, test} from 'vitest'

import {moduleReview} from '../workflows/module-review'
import {ROLES, skillReview} from '../workflows/skill-review'

// One person who holds every role keeps this test short.
const team: Actor = {
  kind: 'person',
  id: 'g-content-team',
  roles: [ROLES.author, ROLES.peer, ROLES.lead, ROLES.approver],
}

const pipeline: Actor = {kind: 'system', id: 'g-genai-pipeline', roles: [ROLES.pipeline]}

const skills = ['skill-ratios-1', 'skill-ratios-2', 'skill-ratios-3'].map((id, i) => ({
  _id: id,
  _type: 'skill',
  title: `Ratios ${i + 1}`,
  body: 'Draft',
  objectives: [],
}))

const ratiosModule = {
  _id: 'module-ratios',
  _type: 'module',
  title: 'Ratios and proportional reasoning',
  skills: skills.map((s) => ({_type: 'reference', _ref: s._id, _key: s._id})),
}

test('a module spawns one skill review per skill and waits for all of them', async () => {
  const bench = createBench({
    now: '2026-12-08T18:00:00.000Z',
    documents: [ratiosModule, ...skills, ...skills.map((s) => ({...s, _id: `drafts.${s._id}`}))],
  })
  await bench.deployDefinitions({expectedMinReaderModel: 14, definitions: [skillReview, moduleReview]})

  const {instance: parent} = await bench.startInstance({
    definition: 'module-review',
    initialFields: [subjectField('module-ratios', {type: 'module'})],
    actor: team,
  })
  expect(parent.currentStage).toBe('skills-in-review')

  const children = await bench.children({instanceId: parent._id})
  expect(children).toHaveLength(3)

  // Walk each child skill review to the end.
  for (const child of children) {
    const id = child._id
    await bench.fireAction({instanceId: id, activity: 'generate', action: 'request-generation', actor: team})
    await bench.completePendingEffect({instanceId: id, effect: 'skill.generate', status: 'done', actor: pipeline})
    await bench.fireAction({
      instanceId: id,
      activity: 'generate',
      action: 'record-generation',
      actor: pipeline,
      params: {completedAt: '2026-12-08T18:01:00Z'},
    })
    await bench.fireAction({instanceId: id, activity: 'generate', action: 'send-to-peer-review', actor: team})
    await bench.fireAction({instanceId: id, activity: 'peer-review', action: 'claim', actor: team})
    await bench.fireAction({instanceId: id, activity: 'peer-review', action: 'peer-approve', actor: team})
    await bench.fireAction({instanceId: id, activity: 'request-lead', action: 'request-lead-review', actor: team})
    await bench.fireAction({instanceId: id, activity: 'lead-review', action: 'lead-approve', actor: team})

    // The parent waits until the last child finishes.
    expect(await bench.currentStage(parent._id)).toBe('skills-in-review')
    await bench.fireAction({instanceId: id, activity: 'final-approval', action: 'final-approve', actor: team})
  }

  expect(await bench.currentStage(parent._id)).toBe('module-sign-off')
  const {instance: done} = await bench.fireAction({instanceId: parent._id, activity: 'sign-off', action: 'sign-off', actor: team})
  expect(done.currentStage).toBe('module-ready')
})
