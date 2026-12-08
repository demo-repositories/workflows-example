import {dataset, partition, projectId} from '@demo/workflows'
import {workflowsDefaultDocumentNode, workflowsStudioPlugin} from '@sanity/workflows-ui/studio-plugin'
import {defineConfig} from 'sanity'
import {structureTool} from 'sanity/structure'

import {gatePublishOnFinalApproval} from './actions/gatedPublish'
import {schemaTypes} from './schemaTypes'

export default defineConfig({
  name: 'default',
  title: 'Modern Classrooms · Curriculum',
  projectId,
  dataset,
  plugins: [
    // Adds a Workflows view to every document.
    structureTool({defaultDocumentNode: workflowsDefaultDocumentNode()}),
    // Workflow strip above the form, the inspector, and the Workflows tool.
    // Definitions are discovered from their subject types (skill, module).
    // Instances live in the workspace dataset, so no workflowResource is needed.
    workflowsStudioPlugin({partition}),
  ],
  schema: {types: schemaTypes},
  document: {
    // Skills publish only after their skill review passes final approval.
    actions: (prev, context) =>
      context.schemaType === 'skill'
        ? prev.map((action) => (action.action === 'publish' ? gatePublishOnFinalApproval(action) : action))
        : prev,
  },
})
