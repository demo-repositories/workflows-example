import {dataset, projectId} from '@demo/workflows'
import {defineCliConfig} from 'sanity/cli'

export default defineCliConfig({
  api: {projectId, dataset},
  server: {port: 3333},
})
