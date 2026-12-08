import type {WorkflowDeploymentInput} from '@sanity/workflows'
import {defineWorkflowConfig} from '@sanity/workflows/define'

import {moduleReview} from './workflows/module-review'
import {skillReview} from './workflows/skill-review'

// Modern Classrooms project 6jp82t8l. A dedicated dataset for workflow
// instances keeps them apart from curriculum content.
export const workflowResource = {type: 'dataset', id: '6jp82t8l.workflows'} as const
export const partition = 'dev'

export const dev = {
  name: 'dev',
  partition,
  expectedMinReaderModel: 14,
  workflowResource,
  resourceAliases: [{name: 'content', resource: {type: 'dataset', id: '6jp82t8l.production'}}],
  definitions: [skillReview, moduleReview],
} satisfies WorkflowDeploymentInput

export default defineWorkflowConfig({deployments: [dev]})
