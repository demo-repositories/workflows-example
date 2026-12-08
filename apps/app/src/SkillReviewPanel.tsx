/**
 * One skill review: current stage, the actions this person may take right now,
 * and a comments box for send-backs. The engine decides what is allowed from
 * the definition (roles, who claimed the review, whether generation finished),
 * so the UI never hard-codes those rules.
 */
import {Button, Card, Heading, Spinner, Stack, Text, TextArea} from '@sanity/ui'
import {actionRendering, errorMessage} from '@sanity/workflows'
import {useWorkflowSession} from '@sanity/workflows-ui/sdk'
import {useState} from 'react'

import {useSkillReviewEngine} from './engine'

const NEEDS_COMMENTS = new Set(['peer-send-back', 'lead-reject', 'final-reject'])

export function SkillReviewPanel({instanceId, title}: {instanceId: string; title?: string}) {
  const engine = useSkillReviewEngine()
  const session = useWorkflowSession({engine, instanceId})
  const [comments, setComments] = useState('')

  if (session.invalid) return <Text>Unreadable review: {session.invalid.message}</Text>
  if (session.error) return <Text>Could not load review: {errorMessage(session.error)}</Text>
  if (session.evaluationError) return <Text>Could not evaluate review: {errorMessage(session.evaluationError)}</Text>
  if (!session.ready || !session.evaluation) return <Spinner />

  const {currentStage, instance} = session.evaluation
  const lastComments = instance.fields?.find((field) => field.name === 'comments')?.value

  return (
    <Card padding={4} radius={2} border>
      <Stack gap={4}>
        {title ? <Heading size={2}>{title}</Heading> : null}
        <Text weight="semibold">Stage: {currentStage.stage.title ?? instance.currentStage}</Text>
        {typeof lastComments === 'string' ? <Text muted>Latest reviewer comments: {lastComments}</Text> : null}
        <TextArea
          placeholder="Comments (required to send back or reject)"
          value={comments}
          onChange={(event) => setComments(event.currentTarget.value)}
        />
        <Stack gap={2}>
          {currentStage.activities.flatMap(({activity, actions}) =>
            actions.map((action) => {
              const rendering = actionRendering(action)
              if (rendering === 'absent' || rendering === 'automation') return null
              const name = action.action.name
              const needsComments = NEEDS_COMMENTS.has(name)
              return (
                <Button
                  key={`${activity.name}/${name}`}
                  mode={needsComments ? 'ghost' : 'default'}
                  tone={needsComments ? 'critical' : 'primary'}
                  disabled={!action.allowed || (needsComments && comments.trim() === '')}
                  text={action.action.title ?? name}
                  onClick={() =>
                    void session.fireAction({
                      activity: activity.name,
                      action: name,
                      ...(needsComments ? {params: {comments}} : {}),
                    })
                  }
                />
              )
            }),
          )}
        </Stack>
      </Stack>
    </Card>
  )
}
