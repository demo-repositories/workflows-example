import {dataset, projectId} from '@demo/workflows'
import {SanityApp, useCurrentUser} from '@sanity/sdk-react'
import {Box, Card, Container, Flex, Heading, Stack, Text, ThemeProvider} from '@sanity/ui'
import {buildTheme} from '@sanity/ui/theme'
import {WorkflowsTelemetryProvider} from '@sanity/workflows-ui/sdk'
import {Suspense} from 'react'

import {ReviewQueue} from './ReviewQueue'

const theme = buildTheme()

function SignedInAs() {
  const user = useCurrentUser()
  if (!user) return null
  const roles = user.roles?.map((role) => role.name).join(', ')
  return (
    <Text size={1} muted>
      Signed in as {user.name}
      {roles ? ` · ${roles}` : ''}
    </Text>
  )
}

export function App() {
  return (
    <ThemeProvider theme={theme}>
      <SanityApp config={[{projectId, dataset}]} fallback={<Text>Loading…</Text>}>
        <WorkflowsTelemetryProvider>
          <Card height="fill" tone="transparent" padding={4}>
            <Container width={2}>
              <Stack gap={5}>
                <Flex align="center" justify="space-between" gap={3}>
                  <Stack gap={2}>
                    <Heading size={3}>Skills in review</Heading>
                    <Text size={1} muted>Curriculum authoring platform · powered by Sanity Workflows</Text>
                  </Stack>
                  <Box>
                    <Suspense fallback={null}>
                      <SignedInAs />
                    </Suspense>
                  </Box>
                </Flex>
                <Suspense fallback={<Text muted>Loading reviews…</Text>}>
                  <ReviewQueue />
                </Suspense>
              </Stack>
            </Container>
          </Card>
        </WorkflowsTelemetryProvider>
      </SanityApp>
    </ThemeProvider>
  )
}

export default App
