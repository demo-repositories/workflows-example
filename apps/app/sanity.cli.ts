import {defineCliConfig} from 'sanity/cli'

// SDK apps run inside the Sanity dashboard and belong to an organization.
// Set SANITY_ORG_ID in the repo's .env (see .env.example).
export default defineCliConfig({
  app: {
    organizationId: process.env.SANITY_ORG_ID ?? 'REPLACE_WITH_ORG_ID',
    entry: './src/App.tsx',
  },
  server: {port: 3334},
})
