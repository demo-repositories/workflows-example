import {organizationId} from '@demo/workflows'
import {defineCliConfig} from 'sanity/cli'

// SDK apps run inside the Sanity dashboard and belong to an organization.
export default defineCliConfig({
  app: {organizationId, entry: './src/App.tsx'},
  server: {port: 3334},
})
