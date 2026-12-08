import {SanityApp} from '@sanity/sdk-react'
import {ThemeProvider} from '@sanity/ui'
import {buildTheme} from '@sanity/ui/theme'
import {WorkflowsTelemetryProvider} from '@sanity/workflows-ui/sdk'

import {ReviewQueue} from './ReviewQueue'

const theme = buildTheme()

export function App() {
  return (
    <SanityApp config={[{projectId: '6jp82t8l', dataset: 'production'}]} fallback={<p>Loading…</p>}>
      <ThemeProvider theme={theme}>
        <WorkflowsTelemetryProvider>
          <ReviewQueue />
        </WorkflowsTelemetryProvider>
      </ThemeProvider>
    </SanityApp>
  )
}
