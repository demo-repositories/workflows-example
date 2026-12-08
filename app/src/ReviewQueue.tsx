/**
 * "Skills in review" for the curriculum authoring platform (CAP).
 *
 * Lists every in-flight skill review, grouped by stage, inside Modern
 * Classrooms' own App SDK app. Writers, reviewers and the final approver never
 * need to open Studio. Selecting a row opens the SkillReviewPanel.
 */
import {Box, Button, Card, Heading, Stack, Text} from '@sanity/ui'
import {errorMessage} from '@sanity/workflows'
import {useWorkflowInstances} from '@sanity/workflows-ui/sdk'
import {useState} from 'react'

import {useSkillReviewEngine} from './engine'
import {SkillReviewPanel} from './SkillReviewPanel'

const STAGE_ORDER = ['generation', 'peer-review', 'lead-request', 'lead-review', 'final-approval']
const STAGE_TITLES: Record<string, string> = {
  generation: 'Generation and author review',
  'peer-review': 'Peer review',
  'lead-request': 'Ready for lead review',
  'lead-review': 'Content lead review',
  'final-approval': 'Final approval',
}

export function ReviewQueue() {
  const engine = useSkillReviewEngine()
  const [selected, setSelected] = useState<string>()
  const {instances, loading, unreadable, error} = useWorkflowInstances({
    engine,
    filter: "definition == 'skill-review' && !defined(completedAt)",
  })

  if (selected) {
    return (
      <Stack gap={3}>
        <Button mode="bleed" text="← Back to the queue" onClick={() => setSelected(undefined)} />
        <SkillReviewPanel instanceId={selected} />
      </Stack>
    )
  }
  if (error) return <Text>Could not load reviews: {errorMessage(error)}</Text>
  if (loading) return <Text muted>Loading reviews…</Text>

  return (
    <Stack gap={4}>
      {unreadable.length > 0 ? <Text muted>{unreadable.length} review(s) could not be read.</Text> : null}
      {STAGE_ORDER.map((stage) => {
        const inStage = (instances ?? []).filter((instance) => instance.currentStage === stage)
        return (
          <Card key={stage} padding={3} radius={2} border>
            <Stack gap={3}>
              <Heading size={1}>
                {STAGE_TITLES[stage]} ({inStage.length})
              </Heading>
              {inStage.length === 0 ? (
                <Text muted size={1}>Nothing here.</Text>
              ) : (
                inStage.map((instance) => (
                  <Box key={instance._id}>
                    <Button mode="ghost" text={instance._id} onClick={() => setSelected(instance._id)} />
                  </Box>
                ))
              )}
            </Stack>
          </Card>
        )
      })}
    </Stack>
  )
}
