import type {WorkflowDeploymentInput} from '@sanity/workflows'
import {defineWorkflowConfig} from '@sanity/workflows/define'

import {partition, workflowResource} from './src/config'
import {moduleReview} from './workflows/module-review'
import {skillReview} from './workflows/skill-review'

export {partition, workflowResource}

export const dev = {
  name: 'dev',
  partition,
  expectedMinReaderModel: 14,
  workflowResource,
  definitions: [skillReview, moduleReview],
} satisfies WorkflowDeploymentInput

export default defineWorkflowConfig({deployments: [dev]})
