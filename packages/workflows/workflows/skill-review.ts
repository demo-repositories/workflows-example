/**
 * Skill review: Modern Classrooms' four-step review chain for one "skill"
 * (the base unit of the curriculum), as a Sanity Workflows definition.
 *
 *   1. Generation      Content author requests GenAI generation, reviews it,
 *                      regenerates as often as needed, then hands it on.
 *   2. Peer review     A peer reviewer claims it, then approves or sends it
 *                      back to the author with a note.
 *   3. Lead review     The author requests content-lead review. The lead
 *                      rejects with comments (back to the author) or approves
 *                      and requests final approval.
 *   4. Final approval  The final approver rejects with comments (back to the
 *                      author) or approves. While here, the skill is locked.
 *   5. Ready to publish (terminal)
 *
 * Roles below are Sanity role names. Create matching custom roles in the
 * project (content-author, peer-reviewer, content-lead, final-approver) and
 * assign them to people.
 */
import {
  defineAction,
  defineActivity,
  defineField,
  defineGuard,
  defineStage,
  defineTransition,
  defineWorkflow,
} from '@sanity/workflows/define'

export const ROLES = {
  author: 'content-author',
  peer: 'peer-reviewer',
  lead: 'content-lead',
  approver: 'final-approver',
  /** Robot role used by the GenAI pipeline's webhook receiver. */
  pipeline: 'genai-pipeline',
} as const

export type RoleMap = {[K in keyof typeof ROLES]: string}

/**
 * Demo project tuepmrvp has no custom roles (they need advanced roles
 * management), and deploy refuses definitions naming roles the project lacks.
 * So the demo deployment builds the same definitions over built-in roles:
 *
 *   content-author           → administrator  (the presenter)
 *   peer-reviewer            → editor
 *   content-lead / approver  → developer
 *   genai-pipeline           → developer      (the local runtime's robot token)
 *
 * Tests and the production shape use ROLES.
 */
export const BUILT_IN_ROLES: RoleMap = {
  author: 'administrator',
  peer: 'editor',
  lead: 'developer',
  approver: 'developer',
  pipeline: 'developer',
}

/** A reject/send-back action that records who sent it back and why. */
function sendBack(name: string, title: string, role: string) {
  return defineAction({
    name,
    title,
    roles: [role],
    status: 'done',
    params: [{type: 'string', name: 'comments', title: 'Comments', required: true}],
    ops: [
      {type: 'field.set', target: {field: 'decision'}, value: {type: 'literal', value: 'send-back'}},
      {type: 'field.set', target: {scope: 'workflow', field: 'comments'}, value: {type: 'param', param: 'comments'}},
    ],
  })
}

/** An approve action that records the decision and the approving actor. */
function approve(name: string, title: string, role: string, recordAs: string) {
  return defineAction({
    name,
    title,
    roles: [role],
    status: 'done',
    ops: [
      {type: 'field.set', target: {field: 'decision'}, value: {type: 'literal', value: 'approve'}},
      {type: 'field.set', target: {scope: 'workflow', field: recordAs}, value: {type: 'actor'}},
    ],
  })
}

const approved = "$allActivitiesDone && $fields.decision == 'approve'"
const sentBack = "$allActivitiesDone && $fields.decision == 'send-back'"

export function defineSkillReview(roles: RoleMap = ROLES) {
  return defineWorkflow({
    name: 'skill-review',
    title: 'Skill review',
    description: 'Generate, peer review, lead review and final approval for one curriculum skill.',
    initialStage: 'generation',
    // Only one open review per skill.
    start: {
      roles: [roles.author],
      requirements: [{type: 'singleSubject', name: 'one-open-review', title: 'This skill is already in review'}],
    },
    fields: [
      defineField({type: 'subject', name: 'subject', title: 'Skill', types: ['skill'], required: true, initialValue: {type: 'input'}}),
      // Latest reviewer comments. The author sees them when work comes back.
      defineField({type: 'string', name: 'comments', title: 'Reviewer comments'}),
      // Written by the GenAI effect when it submits a request to the pipeline.
      defineField({type: 'string', name: 'generationRequestId', title: 'Generation request'}),
      // Written by the pipeline's webhook (record-generation) when a round finishes.
      defineField({type: 'string', name: 'generatedAt', title: 'Last generated'}),
      defineField({type: 'actor', name: 'peerReviewer', title: 'Peer reviewer'}),
      defineField({type: 'actor', name: 'peerApprovedBy', title: 'Peer approved by'}),
      defineField({type: 'actor', name: 'leadApprovedBy', title: 'Lead approved by'}),
      defineField({type: 'actor', name: 'finalApprovedBy', title: 'Final approved by'}),
    ],
    stages: [
      // 1 ─ Generation and author review
      defineStage({
        name: 'generation',
        title: 'Generation and author review',
        activities: [
          defineActivity({
            name: 'generate',
            title: 'Generate and review the skill',
            actions: [
              // Queues an effect whose handler submits a request to the GenAI pipeline
              // (effects/generate-skill.ts). The pipeline never writes to Sanity directly.
              defineAction({
                name: 'request-generation',
                title: 'Generate (or regenerate)',
                roles: [roles.author],
                params: [{type: 'string', name: 'instructions', title: 'Instructions for this round'}],
                effects: [
                  {
                    name: 'skill.generate',
                    bindings: {
                      skill: '$fields.subject.id',
                      instructions: '$params.instructions',
                      reviewerComments: '$fields.comments',
                    },
                  },
                ],
              }),
              // The pipeline's webhook receiver (webhooks/genai-callback.ts) stores the
              // generated content, then fires this action with a robot token.
              defineAction({
                name: 'record-generation',
                title: 'Generation finished',
                roles: [roles.pipeline],
                params: [{type: 'string', name: 'completedAt', title: 'Completed at', required: true}],
                ops: [
                  {type: 'field.set', target: {scope: 'workflow', field: 'generatedAt'}, value: {type: 'param', param: 'completedAt'}},
                ],
              }),
              defineAction({
                name: 'send-to-peer-review',
                title: 'Send to peer review',
                roles: [roles.author],
                filter: 'defined($fields.generatedAt)',
                status: 'done',
              }),
            ],
          }),
        ],
        transitions: [defineTransition({name: 'to-peer-review', to: 'peer-review'})],
      }),

      // 2 ─ Peer review (collaborative: send back to the author as often as needed)
      defineStage({
        name: 'peer-review',
        title: 'Peer review',
        fields: [defineField({type: 'string', name: 'decision'})],
        activities: [
          defineActivity({
            name: 'peer-review',
            title: 'Peer review the skill',
            actions: [
              defineAction({
                name: 'claim',
                title: 'Take this review',
                roles: [roles.peer],
                filter: '!defined($fields.peerReviewer)',
                ops: [{type: 'field.set', target: {scope: 'workflow', field: 'peerReviewer'}, value: {type: 'actor'}}],
              }),
              defineAction({
                ...approve('peer-approve', 'Looks good', roles.peer, 'peerApprovedBy'),
                filter: '$fields.peerReviewer.id == $actor.id',
              }),
              defineAction({
                ...sendBack('peer-send-back', 'Send back to author', roles.peer),
                filter: '$fields.peerReviewer.id == $actor.id',
              }),
            ],
          }),
        ],
        transitions: [
          defineTransition({name: 'to-lead-request', to: 'lead-request', when: approved}),
          defineTransition({name: 'back-to-author', to: 'generation', when: sentBack}),
        ],
      }),

      // 3a ─ Author asks for content-lead review
      defineStage({
        name: 'lead-request',
        title: 'Ready for lead review',
        activities: [
          defineActivity({
            name: 'request-lead',
            title: 'Request content-lead review',
            actions: [defineAction({name: 'request-lead-review', title: 'Request lead review', roles: [roles.author], status: 'done'})],
          }),
        ],
        transitions: [defineTransition({name: 'to-lead-review', to: 'lead-review'})],
      }),

      // 3b ─ Content lead: reject with comments, or approve and request final approval
      defineStage({
        name: 'lead-review',
        title: 'Content lead review',
        fields: [defineField({type: 'string', name: 'decision'})],
        activities: [
          defineActivity({
            name: 'lead-review',
            title: 'Review as content lead',
            actions: [
              approve('lead-approve', 'Approve and request final approval', roles.lead, 'leadApprovedBy'),
              sendBack('lead-reject', 'Reject with comments', roles.lead),
            ],
          }),
        ],
        transitions: [
          defineTransition({name: 'to-final-approval', to: 'final-approval', when: approved}),
          defineTransition({name: 'lead-back-to-author', to: 'generation', when: sentBack}),
        ],
      }),

      // 4 ─ Final approval. The guard locks the skill's content while it is here.
      defineStage({
        name: 'final-approval',
        title: 'Final approval',
        fields: [defineField({type: 'string', name: 'decision'})],
        guards: [
          defineGuard({
            name: 'lock-skill',
            match: {idRefs: [{type: 'fieldRead', field: 'subject'}], actions: ['update']},
            predicate: '!delta::changedAny((title, body, objectives))',
          }),
        ],
        activities: [
          defineActivity({
            name: 'final-approval',
            title: 'Final approval',
            actions: [
              approve('final-approve', 'Approve for publication', roles.approver, 'finalApprovedBy'),
              sendBack('final-reject', 'Reject with comments', roles.approver),
            ],
          }),
        ],
        transitions: [
          defineTransition({name: 'to-ready', to: 'ready-to-publish', when: approved}),
          defineTransition({name: 'final-back-to-author', to: 'generation', when: sentBack}),
        ],
      }),

      // 5 ─ Terminal. Publishing creates a new immutable version in their app.
      defineStage({name: 'ready-to-publish', title: 'Ready to publish'}),
    ],
  })
}

export const skillReview = defineSkillReview()
