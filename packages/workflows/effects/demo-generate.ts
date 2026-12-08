/**
 * Demo stand-in for the GenAI pipeline, run by the local runtime
 * (apps/runtime). It takes the same path the real pipeline does:
 *
 *   1. The effect handler "submits" a request and records its id.
 *   2. A few seconds later the "pipeline" writes generated content to the
 *      skill draft and fires `record-generation` as the genai-pipeline robot,
 *      exactly like webhooks/genai-callback.ts.
 *
 * The production handler is effects/generate-skill.ts.
 */
import type {SanityClient} from '@sanity/client'
import {extractDocumentId, type EffectHandler, type Engine} from '@sanity/workflows'

const GENERATION_DELAY_MS = Number(process.env.DEMO_GENERATION_DELAY_MS ?? 4000)

type Deps = {client: SanityClient; engine: () => Engine}

export function createDemoGenerateSkill({client, engine}: Deps): EffectHandler {
  return async (params, ctx) => {
    if (typeof params.skill !== 'string') throw new Error('skill must be a GDR URI')
    const skillId = extractDocumentId(params.skill)
    const requestId = `demo_${ctx.effectKey.slice(-8)}`
    ctx.log(`submitted demo generation ${requestId} for ${skillId}`)

    // The "pipeline" answers asynchronously, like a webhook would.
    setTimeout(() => {
      void finishGeneration({client, engine: engine(), skillId, instanceId: ctx.instanceId, params}).catch(
        (error: unknown) => console.error(`[pipeline] generation for ${skillId} failed:`, error),
      )
    }, GENERATION_DELAY_MS)

    return {
      ops: [
        {type: 'field.set', target: {scope: 'workflow', field: 'generationRequestId'}, value: {type: 'literal', value: requestId}},
      ],
    }
  }
}

async function finishGeneration(args: {
  client: SanityClient
  engine: Engine
  skillId: string
  instanceId: string
  params: Record<string, unknown>
}) {
  const {client, engine, skillId, instanceId, params} = args
  const published = await client.getDocument<{_type: string; title?: string}>(skillId)
  const draft = await client.getDocument<{_type: string; title?: string}>(`drafts.${skillId}`)
  const title = draft?.title ?? published?.title ?? 'this skill'
  const now = new Date().toISOString()
  const instructions = typeof params.instructions === 'string' && params.instructions ? params.instructions : null
  const comments = typeof params.reviewerComments === 'string' && params.reviewerComments ? params.reviewerComments : null

  const intro = `Generated ${new Date(now).toLocaleTimeString()} for "${title}".`
  const notes = [instructions && `Instructions: ${instructions}`, comments && `Addressed reviewer comments: ${comments}`]
    .filter(Boolean)
    .join(' ')

  // Store the generated content on the skill draft, as the real webhook does.
  await client
    .transaction()
    .createIfNotExists({...(published ?? {_type: 'skill'}), _id: `drafts.${skillId}`})
    .patch(`drafts.${skillId}`, (patch) =>
      patch.set({
        body: [block(intro), ...(notes ? [block(notes)] : []), block(lessonText(title))],
        objectives: [
          `Explain the steps for ${title.toLowerCase()} in their own words`,
          `Solve three practice problems on ${title.toLowerCase()} without help`,
          'Check an answer by substituting it back into the equation',
        ],
      }),
    )
    .commit()

  await engine.fireAction({
    instanceId,
    activity: 'generate',
    action: 'record-generation',
    params: {completedAt: now},
  })
  console.log(`[pipeline] generation finished for ${skillId}`)
}

function lessonText(title: string) {
  return (
    `In this skill students practise ${title.toLowerCase()}. They watch a short instructional video, ` +
    'work through guided examples at their own pace, then show mastery on a short check before moving on.'
  )
}

function block(text: string) {
  const key = Math.random().toString(36).slice(2, 10)
  return {
    _type: 'block',
    _key: key,
    style: 'normal',
    markDefs: [],
    children: [{_type: 'span', _key: `${key}s`, text, marks: []}],
  }
}
