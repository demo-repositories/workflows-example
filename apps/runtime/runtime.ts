/**
 * Local workflow runtime for the demo.
 *
 * In production this job belongs to the generated Sanity Functions (a drain on
 * instance writes and a scheduled heartbeat: `sanity-workflows blueprints
 * generate`). For a localhost demo, this loop does the same work every couple
 * of seconds with the genai-pipeline robot token:
 *
 *   - tick every in-flight instance, so triggered actions (module fan-out,
 *     "all skills reviewed") and auto-transitions advance;
 *   - drain queued effects, dispatching `skill.generate` to the fake pipeline.
 */
import {createClient} from '@sanity/client'
import {
  createEngine,
  ENGINE_API_VERSION,
  errorMessage,
  inFlightFilter,
  WORKFLOW_INSTANCE_TYPE,
  type Engine,
} from '@sanity/workflows'
import {dataset, partition, projectId, workflowResource} from '@demo/workflows'
import {createDemoGenerateSkill} from '@demo/workflows/effects/demo'

const token = process.env.SANITY_RUNTIME_TOKEN
if (!token) {
  console.error('SANITY_RUNTIME_TOKEN is missing. Run `pnpm setup:access` or add a genai-pipeline robot token to .env.')
  process.exit(1)
}
const INTERVAL_MS = Number(process.env.RUNTIME_INTERVAL_MS ?? 2000)

const client = createClient({projectId, dataset, apiVersion: ENGINE_API_VERSION, token, useCdn: false})

const engine: Engine = createEngine({
  client,
  workflowResource,
  partition,
  executionContext: {kind: 'drainer', id: 'local-demo-runtime'},
  effects: {
    handlers: {'skill.generate': createDemoGenerateSkill({client, engine: () => engine})},
    missingHandler: 'fail',
  },
})

const query = `*[_type == $type && tag == $tag && ${inFlightFilter()}]._id`

async function pass() {
  const ids = await client.fetch<string[], Record<string, string>>(query, {
    type: WORKFLOW_INSTANCE_TYPE,
    tag: partition,
  })
  for (const instanceId of ids) {
    try {
      const ticked = await engine.tick({instanceId})
      if (ticked.changed) console.log(`[tick] ${instanceId} → ${ticked.instance.currentStage}`)
      const pending = await engine.listPendingEffects({instanceId})
      if (pending.length > 0) {
        const drained = await engine.drainEffects({instanceId})
        console.log(`[drain] ${instanceId}:`, JSON.stringify(drained))
      }
    } catch (error) {
      console.warn(`[runtime] ${instanceId}: ${errorMessage(error)}`)
    }
  }
}

console.log(`Local workflow runtime on ${projectId}/${dataset}, partition "${partition}", every ${INTERVAL_MS}ms`)
let running = false
setInterval(() => {
  if (running) return
  running = true
  pass()
    .catch((error: unknown) => console.error('[runtime] pass failed:', errorMessage(error)))
    .finally(() => {
      running = false
    })
}, INTERVAL_MS)
