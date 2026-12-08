import {dataset, partition, projectId} from '@demo/workflows'
import {workflowsDefaultDocumentNode, workflowsStudioPlugin} from '@sanity/workflows-ui/studio-plugin'
import {defineConfig} from 'sanity'
import {structureTool} from 'sanity/structure'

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
})
