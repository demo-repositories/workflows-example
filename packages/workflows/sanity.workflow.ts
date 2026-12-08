import type {WorkflowDeploymentInput} from '@sanity/workflows'
import {defineWorkflowConfig} from '@sanity/workflows/define'

import {partition, workflowResource} from './src/config'
import {defineModuleReview} from './workflows/module-review'
import {defineSkillReview} from './workflows/skill-review'

export {partition, workflowResource}

export const dev = {
  name: 'dev',
  partition,
  expectedMinReaderModel: 14,
  workflowResource,
  // Custom project roles: content-author, peer-reviewer, content-lead, final-approver, genai-pipeline.
  // BUILT_IN_ROLES is the fallback for projects without custom roles.
  definitions: [defineSkillReview(), defineModuleReview()],
} satisfies WorkflowDeploymentInput

export default defineWorkflowConfig({deployments: [dev]})
