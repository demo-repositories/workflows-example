/**
 * Effect handler for `skill.generate`.
 *
 * Keeps the architectural boundary Modern Classrooms already has: the GenAI
 * pipeline never writes to Sanity. This handler only submits a request and
 * records its id. The pipeline calls back by webhook (webhooks/genai-callback.ts),
 * which stores the result and reports the round as finished.
 *
 * Runs in a server runtime: a generated Sanity Function drain
 * (`npx @sanity/workflows-cli blueprints generate`) or your own service calling
 * engine.drainEffects(). Handlers must be safe to run more than once.
 */
import {extractDocumentId, type EffectHandler} from '@sanity/workflows'

const PIPELINE_URL = process.env.GENAI_PIPELINE_URL ?? 'https://genai.example.org/v1/skills/generate'
const CALLBACK_URL = process.env.GENAI_CALLBACK_URL ?? 'https://cap.example.org/api/genai-callback'

export const generateSkill: EffectHandler = async (params, ctx) => {
  if (typeof params.skill !== 'string') throw new Error('skill must be a GDR URI')
  const skillId = extractDocumentId(params.skill)

  const response = await fetch(PIPELINE_URL, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${process.env.GENAI_PIPELINE_TOKEN}`,
      // Same effect key on a retry, so the pipeline can de-duplicate.
      'idempotency-key': ctx.effectKey,
    },
    body: JSON.stringify({
      skillId,
      instructions: params.instructions ?? null,
      reviewerComments: params.reviewerComments ?? null,
      callbackUrl: CALLBACK_URL,
      // Echoed back on the webhook so the receiver knows which instance to update.
      context: {instanceId: ctx.instanceId},
    }),
  })
  if (!response.ok) throw new Error(`GenAI pipeline refused the request: ${response.status}`)
  const {requestId} = (await response.json()) as {requestId: string}
  ctx.log(`submitted generation ${requestId} for ${skillId}`)

  return {
    ops: [
      {type: 'field.set', target: {scope: 'workflow', field: 'generationRequestId'}, value: {type: 'literal', value: requestId}},
    ],
  }
}

export const effectHandlers: Record<string, EffectHandler> = {
  'skill.generate': generateSkill,
}
