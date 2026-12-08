import type {WorkflowDeploymentInput} from '@sanity/workflows'
import {defineWorkflowConfig} from '@sanity/workflows/define'

import {partition, workflowResource} from './src/config'
import {defineModuleReview} from './workflows/module-review'
import {BUILT_IN_ROLES, defineSkillReview} from './workflows/skill-review'

export {partition, workflowResource}

export const dev = {
  name: 'dev',
  partition,
  expectedMinReaderModel: 14,
  workflowResource,
  // Built-in roles stand in for the custom ones on the demo project; see BUILT_IN_ROLES.
  definitions: [defineSkillReview(BUILT_IN_ROLES), defineModuleReview(BUILT_IN_ROLES)],
} satisfies WorkflowDeploymentInput

export default defineWorkflowConfig({deployments: [dev]})
