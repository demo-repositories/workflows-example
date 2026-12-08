/**
 * Module review: fans out one skill-review per skill in a module, waits for
 * all of them, then asks the content lead to sign off on the module as a whole.
 *
 * Shows subworkflows: the parent spawns a cohort of child instances, and a
 * triggered action resolves once no child is still active.
 */
import {
  defineAction,
  defineActivity,
  defineField,
  defineStage,
  defineTransition,
  defineWorkflow,
} from '@sanity/workflows/define'

import {ROLES, type RoleMap} from './skill-review'

export function defineModuleReview(roles: RoleMap = ROLES) {
  return defineWorkflow({
    name: 'module-review',
    title: 'Module review',
    description: 'Runs a skill review for every skill in a module, then a module-level sign-off.',
    initialStage: 'skills-in-review',
    start: {roles: [roles.author, roles.lead]},
    fields: [
      defineField({type: 'subject', name: 'subject', title: 'Module', types: ['module'], required: true, initialValue: {type: 'input'}}),
      defineField({type: 'actor', name: 'signedOffBy', title: 'Signed off by'}),
    ],
    stages: [
      defineStage({
        name: 'skills-in-review',
        title: 'Skills in review',
        activities: [
          defineActivity({
            name: 'skills',
            title: 'Review every skill in the module',
            actions: [
              // Fires on entry: one skill-review child per skill the module references.
              defineAction({
                name: 'fan-out',
                title: 'Start a review for each skill',
                when: 'true',
                spawn: {
                  forEach: '$fields.subject->skills[]->',
                  definition: {name: 'skill-review'},
                  with: {subject: '$row'},
                  onExit: 'abort',
                },
              }),
              // Resolves when the cohort exists and no child is still active.
              defineAction({
                name: 'all-skills-done',
                title: 'All skills reviewed',
                when:
                  "count($subworkflows[activity == 'skills' && current]) > 0 && " +
                  "count($subworkflows[activity == 'skills' && current && status == 'active']) == 0",
                status: 'done',
              }),
            ],
          }),
        ],
        transitions: [defineTransition({name: 'to-sign-off', to: 'module-sign-off'})],
      }),
      defineStage({
        name: 'module-sign-off',
        title: 'Module sign-off',
        activities: [
          defineActivity({
            name: 'sign-off',
            title: 'Sign off the module',
            actions: [
              defineAction({
                name: 'sign-off',
                title: 'Sign off',
                roles: [roles.lead],
                status: 'done',
                ops: [{type: 'field.set', target: {field: 'signedOffBy'}, value: {type: 'actor'}}],
              }),
            ],
          }),
        ],
        transitions: [defineTransition({name: 'to-done', to: 'module-ready'})],
      }),
      defineStage({name: 'module-ready', title: 'Module ready'}),
    ],
  })
}

export const moduleReview = defineModuleReview()
