/**
 * "Skills in review" for the curriculum authoring platform (CAP).
 *
 * Lists every in-flight skill review, grouped by stage, inside Modern
 * Classrooms' own App SDK app. Writers, reviewers and the final approver never
 * need to open Studio. Selecting a row opens the SkillReviewPanel.
 */
import {useQuery} from '@sanity/sdk-react'
import {Badge, Button, Card, Flex, Heading, Stack, Text} from '@sanity/ui'
import {errorMessage, extractDocumentId, type WorkflowInstance} from '@sanity/workflows'
import {useWorkflowInstances} from '@sanity/workflows-ui/sdk'
import {useMemo, useState} from 'react'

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

/** The skill id a review is about, from its `subject` field. */
function subjectId(instance: WorkflowInstance): string | undefined {
  const value = instance.fields?.find((field) => field.name === 'subject')?.value as unknown
  const gdr = typeof value === 'string' ? value : (value as {id?: unknown} | undefined)?.id
  if (typeof gdr !== 'string') return undefined
  try {
    return extractDocumentId(gdr)
  } catch {
    return gdr
  }
}

function useSkillTitles() {
  const {data} = useQuery<{_id: string; title?: string}[]>({query: `*[_type == "skill"]{_id, title}`})
  return useMemo(() => new Map((data ?? []).map((skill) => [skill._id.replace(/^drafts\./, ''), skill.title])), [data])
}

export function ReviewQueue() {
  const engine = useSkillReviewEngine()
  const titles = useSkillTitles()
  const [selected, setSelected] = useState<string>()
  const {instances, loading, unreadable, error} = useWorkflowInstances({
    engine,
    filter: "definition == 'skill-review' && !defined(completedAt)",
  })

  if (selected) {
    return (
      <Stack gap={3}>
        <Button mode="bleed" text="← Back to the queue" onClick={() => setSelected(undefined)} />
        <SkillReviewPanel instanceId={selected} title={titleFor(instances?.find((i) => i._id === selected))} />
      </Stack>
    )
  }
  function titleFor(instance: WorkflowInstance | undefined) {
    const id = instance && subjectId(instance)
    return (id && titles.get(id)) ?? id ?? instance?._id ?? 'Skill'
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
                  <Card key={instance._id} padding={2} radius={2} tone="default" border>
                    <Flex align="center" justify="space-between" gap={3}>
                      <Text weight="medium">{titleFor(instance)}</Text>
                      <Flex align="center" gap={2}>
                        {instance.ancestors.length > 0 ? <Badge tone="primary">Part of a module review</Badge> : null}
                        <Button mode="ghost" text="Open" onClick={() => setSelected(instance._id)} />
                      </Flex>
                    </Flex>
                  </Card>
                ))
              )}
            </Stack>
          </Card>
        )
      })}
    </Stack>
  )
}
