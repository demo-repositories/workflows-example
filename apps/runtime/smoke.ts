/**
 * End-to-end smoke test against the live project. Run it with the local
 * runtime going (`pnpm dev:runtime`) and an administrator token:
 *
 *   SANITY_AUTH_TOKEN=... pnpm smoke
 *
 * 1. Starts a skill review on "Graphing linear equations" and requests generation.
 * 2. Waits for the runtime's fake pipeline to fill the draft and record the
 *    round, so "Send to peer review" becomes allowed.
 * 3. Starts a module review and waits for one child review per skill.
 *
 * Leaves instances behind; run `pnpm reset && pnpm seed` afterwards.
 */
import {createClient} from '@sanity/client'
import {createEngine, ENGINE_API_VERSION, gdrRef, type Engine} from '@sanity/workflows'
import {dataset, partition, projectId, workflowResource} from '@demo/workflows'

const token = process.env.SANITY_AUTH_TOKEN
if (!token) throw new Error('Set SANITY_AUTH_TOKEN to an administrator (content-author) token.')
const client = createClient({projectId, dataset, apiVersion: ENGINE_API_VERSION, token, useCdn: false})
const engine: Engine = createEngine({client, workflowResource, partition})

const subject = (documentId: string, type: string) => ({
  type: 'subject' as const,
  name: 'subject',
  value: gdrRef({res: workflowResource, documentId, type}),
})

async function waitFor(label: string, check: () => Promise<boolean>, timeoutMs = 60_000) {
  const until = Date.now() + timeoutMs
  while (Date.now() < until) {
    if (await check()) return console.log(`✔ ${label}`)
    await new Promise((resolve) => setTimeout(resolve, 1500))
  }
  throw new Error(`✖ timed out waiting for: ${label}`)
}

// 1–2. Skill review with generation
const {instance} = await engine.startInstance({
  definition: 'skill-review',
  initialFields: [subject('skill-graphing-linear-equations', 'skill')],
})
console.log(`✔ started skill-review ${instance._id} (${instance.currentStage})`)
await engine.fireAction({instanceId: instance._id, activity: 'generate', action: 'request-generation', params: {instructions: 'Smoke test'}})
console.log('✔ requested generation')
await waitFor('fake pipeline recorded the generation round', async () => {
  const evaluation = await engine.evaluate({instanceId: instance._id})
  const send = evaluation.currentStage.activities
    .flatMap((activity) => activity.actions)
    .find((action) => action.action.name === 'send-to-peer-review')
  return Boolean(send?.allowed)
})
await engine.fireAction({instanceId: instance._id, activity: 'generate', action: 'send-to-peer-review'})
const after = await engine.evaluate({instanceId: instance._id})
console.log(`✔ sent to peer review → stage ${after.instance.currentStage}`)

// 3. Module review fan-out
const {instance: parent} = await engine.startInstance({
  definition: 'module-review',
  initialFields: [subject('module-linear-equations', 'module')],
})
console.log(`✔ started module-review ${parent._id}`)
await waitFor('module review spawned 3 child skill reviews', async () => {
  const children = await client.fetch<number, Record<string, string>>(
    `count(*[_type == "sanity.workflow.instance" && definition == "skill-review" && $parent in ancestors[].id])`,
    {parent: gdrRef({res: workflowResource, documentId: parent._id, type: 'sanity.workflow.instance'}).id},
  )
  const fresh = await client.getDocument<{subworkflows?: unknown}>(parent._id)
  if (children >= 3) return true
  if (fresh?.subworkflows) console.log('  subworkflows:', JSON.stringify(fresh.subworkflows).slice(0, 300))
  return false
}, 30_000)
console.log('Smoke test passed.')
