/**
 * Webhook receiver for the GenAI pipeline, e.g. a Next.js route handler at
 * app/api/genai-callback/route.ts.
 *
 * 1. Verifies the pipeline's signature.
 * 2. Writes the generated structured content to the skill draft (their app's
 *    existing storage logic goes here; immutable published versions are untouched).
 * 3. Fires `record-generation` with a robot token whose role is `genai-pipeline`,
 *    so the workflow's history shows the pipeline finished this round.
 */
import {createClient} from '@sanity/client'
import {createEngine, ENGINE_API_VERSION} from '@sanity/workflows'

import {dataset, partition, projectId, workflowResource} from '../src/config'

const pipelineClient = createClient({
  projectId: process.env.SANITY_PROJECT_ID ?? projectId,
  dataset: process.env.SANITY_DATASET ?? dataset,
  apiVersion: ENGINE_API_VERSION,
  token: process.env.SANITY_GENAI_ROBOT_TOKEN, // robot token holding the genai-pipeline role
  useCdn: false,
})

const engine = createEngine({client: pipelineClient, workflowResource, partition})

type PipelineCallback = {
  requestId: string
  skillId: string
  completedAt: string
  context: {instanceId: string}
  content: Record<string, unknown>
}

export async function POST(request: Request): Promise<Response> {
  if (!(await verifySignature(request))) return new Response('bad signature', {status: 401})
  const payload = (await request.json()) as PipelineCallback

  // Store the generated content on the skill draft.
  await pipelineClient
    .patch(`drafts.${payload.skillId}`)
    .set(payload.content)
    .commit()

  await engine.fireAction({
    instanceId: payload.context.instanceId,
    activity: 'generate',
    action: 'record-generation',
    params: {completedAt: payload.completedAt},
  })
  return new Response(null, {status: 204})
}

async function verifySignature(request: Request): Promise<boolean> {
  // Replace with the pipeline's HMAC check.
  return request.headers.get('x-pipeline-signature') === process.env.GENAI_WEBHOOK_SECRET
}
