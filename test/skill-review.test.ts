import {ActionDisabledError, StartNotAllowedError, type Actor} from '@sanity/workflows'
import {createBench, GuardDeniedError, subjectField} from '@sanity/workflows-test'
import {expect, test} from 'vitest'

import {ROLES, skillReview} from '../workflows/skill-review'

const author: Actor = {kind: 'person', id: 'g-author-1', roles: [ROLES.author]}
const peer: Actor = {kind: 'person', id: 'g-peer-1', roles: [ROLES.peer]}
const otherPeer: Actor = {kind: 'person', id: 'g-peer-2', roles: [ROLES.peer]}
const lead: Actor = {kind: 'person', id: 'g-lead-1', roles: [ROLES.lead]}
const approver: Actor = {kind: 'person', id: 'g-final-approver', roles: [ROLES.approver]}
const pipeline: Actor = {kind: 'system', id: 'g-genai-pipeline', roles: [ROLES.pipeline]}

async function startReview() {
  const skill = {_id: 'skill-ratios-1', _type: 'skill', title: 'Understand ratios', body: 'Draft', objectives: []}
  const bench = createBench({
    now: '2026-12-08T18:00:00.000Z',
    documents: [skill, {...skill, _id: 'drafts.skill-ratios-1'}],
  })
  await bench.deployDefinitions({expectedMinReaderModel: 14, definitions: [skillReview]})
  const {instance} = await bench.startInstance({
    definition: 'skill-review',
    initialFields: [subjectField('skill-ratios-1', {type: 'skill'})],
    actor: author,
  })
  return {bench, id: instance._id}
}

/**
 * Act as the runtime and the pipeline: the effect handler submits the request
 * (recording its id), then the webhook receiver reports the finished round.
 */
async function finishGeneration(bench: Awaited<ReturnType<typeof startReview>>['bench'], id: string) {
  await bench.completePendingEffect({
    instanceId: id,
    effect: 'skill.generate',
    status: 'done',
    ops: [{type: 'field.set', target: {scope: 'workflow', field: 'generationRequestId'}, value: {type: 'literal', value: 'req_123'}}],
    actor: pipeline,
  })
  await bench.fireAction({
    instanceId: id,
    activity: 'generate',
    action: 'record-generation',
    actor: pipeline,
    params: {completedAt: '2026-12-08T18:01:00Z'},
  })
}

async function generateAndSend(bench: Awaited<ReturnType<typeof startReview>>['bench'], id: string) {
  await bench.fireAction({instanceId: id, activity: 'generate', action: 'request-generation', actor: author})
  await finishGeneration(bench, id)
  await bench.fireAction({instanceId: id, activity: 'generate', action: 'send-to-peer-review', actor: author})
}

test('happy path: generation → peer → lead → final approval → ready to publish', async () => {
  const {bench, id} = await startReview()
  expect(await bench.currentStage(id)).toBe('generation')

  await generateAndSend(bench, id)
  expect(await bench.currentStage(id)).toBe('peer-review')

  await bench.fireAction({instanceId: id, activity: 'peer-review', action: 'claim', actor: peer})
  await bench.fireAction({instanceId: id, activity: 'peer-review', action: 'peer-approve', actor: peer})
  expect(await bench.currentStage(id)).toBe('lead-request')

  await bench.fireAction({instanceId: id, activity: 'request-lead', action: 'request-lead-review', actor: author})
  await bench.fireAction({instanceId: id, activity: 'lead-review', action: 'lead-approve', actor: lead})
  expect(await bench.currentStage(id)).toBe('final-approval')

  const {instance} = await bench.fireAction({instanceId: id, activity: 'final-approval', action: 'final-approve', actor: approver})
  expect(instance.currentStage).toBe('ready-to-publish')
})

test('only the pipeline can report a finished generation', async () => {
  const {bench, id} = await startReview()
  await bench.fireAction({instanceId: id, activity: 'generate', action: 'request-generation', actor: author})
  await expect(
    bench.fireAction({instanceId: id, activity: 'generate', action: 'record-generation', actor: author, params: {completedAt: 'now'}}),
  ).rejects.toBeInstanceOf(ActionDisabledError)
})

test('the author cannot hand off before a generation round has finished', async () => {
  const {bench, id} = await startReview()
  await bench.fireAction({instanceId: id, activity: 'generate', action: 'request-generation', actor: author})
  await expect(
    bench.fireAction({instanceId: id, activity: 'generate', action: 'send-to-peer-review', actor: author}),
  ).rejects.toBeInstanceOf(ActionDisabledError)
})

test('peer review can send work back to the author with comments', async () => {
  const {bench, id} = await startReview()
  await generateAndSend(bench, id)
  await bench.fireAction({instanceId: id, activity: 'peer-review', action: 'claim', actor: peer})
  await bench.fireAction({
    instanceId: id,
    activity: 'peer-review',
    action: 'peer-send-back',
    actor: peer,
    params: {comments: 'Example 2 uses the wrong unit'},
  })
  expect(await bench.currentStage(id)).toBe('generation')
  expect(await bench.activityStatus(id, 'generate')).toBe('active')
})

test('only the peer who claimed the review can decide it', async () => {
  const {bench, id} = await startReview()
  await generateAndSend(bench, id)
  await bench.fireAction({instanceId: id, activity: 'peer-review', action: 'claim', actor: peer})
  await expect(
    bench.fireAction({instanceId: id, activity: 'peer-review', action: 'peer-approve', actor: otherPeer}),
  ).rejects.toBeInstanceOf(ActionDisabledError)
})

test('a content lead rejection returns the skill to the author', async () => {
  const {bench, id} = await startReview()
  await generateAndSend(bench, id)
  await bench.fireAction({instanceId: id, activity: 'peer-review', action: 'claim', actor: peer})
  await bench.fireAction({instanceId: id, activity: 'peer-review', action: 'peer-approve', actor: peer})
  await bench.fireAction({instanceId: id, activity: 'request-lead', action: 'request-lead-review', actor: author})
  await bench.fireAction({
    instanceId: id,
    activity: 'lead-review',
    action: 'lead-reject',
    actor: lead,
    params: {comments: 'Align the vocabulary with the state standard'},
  })
  expect(await bench.currentStage(id)).toBe('generation')
})

test('a writer cannot give final approval', async () => {
  const {bench, id} = await startReview()
  await generateAndSend(bench, id)
  await bench.fireAction({instanceId: id, activity: 'peer-review', action: 'claim', actor: peer})
  await bench.fireAction({instanceId: id, activity: 'peer-review', action: 'peer-approve', actor: peer})
  await bench.fireAction({instanceId: id, activity: 'request-lead', action: 'request-lead-review', actor: author})
  await bench.fireAction({instanceId: id, activity: 'lead-review', action: 'lead-approve', actor: lead})
  await expect(
    bench.fireAction({instanceId: id, activity: 'final-approval', action: 'final-approve', actor: author}),
  ).rejects.toBeInstanceOf(ActionDisabledError)
})

test('the skill is locked while it waits for final approval', async () => {
  const {bench, id} = await startReview()
  await generateAndSend(bench, id)
  await bench.fireAction({instanceId: id, activity: 'peer-review', action: 'claim', actor: peer})
  await bench.fireAction({instanceId: id, activity: 'peer-review', action: 'peer-approve', actor: peer})
  await bench.fireAction({instanceId: id, activity: 'request-lead', action: 'request-lead-review', actor: author})
  await bench.fireAction({instanceId: id, activity: 'lead-review', action: 'lead-approve', actor: lead})

  await expect(
    bench.editDocument({documentId: 'drafts.skill-ratios-1', patch: {set: {body: 'Edited during final approval'}}}),
  ).rejects.toThrow(GuardDeniedError)

  // A rejection unlocks it again.
  await bench.fireAction({
    instanceId: id,
    activity: 'final-approval',
    action: 'final-reject',
    actor: approver,
    params: {comments: 'Needs a second worked example'},
  })
  await bench.editDocument({documentId: 'drafts.skill-ratios-1', patch: {set: {body: 'Revised'}}})
})

test('a second open review on the same skill is refused', async () => {
  const {bench} = await startReview()
  await expect(
    bench.startInstance({
      definition: 'skill-review',
      initialFields: [subjectField('skill-ratios-1', {type: 'skill'})],
      actor: author,
    }),
  ).rejects.toBeInstanceOf(StartNotAllowedError)
})
