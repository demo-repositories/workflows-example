import {dataset, partition, projectId} from '@demo/workflows'
import {useEffect, useState} from 'react'
import {type DocumentActionComponent, type DocumentActionProps, useClient} from 'sanity'

const READY_STAGE = 'ready-to-publish'
const STAGE_TITLES: Record<string, string> = {
  'generation': 'Generation and author review',
  'peer-review': 'Peer review',
  'lead-request': 'Ready for lead review',
  'lead-review': 'Content lead review',
  'final-approval': 'Final approval',
}

// The newest non-aborted skill review of this skill. Its subject is stored as a
// global document reference in the instance's `fields` array.
const LATEST_REVIEW = `*[
  _type == "sanity.workflow.instance" && tag == $tag && definition == "skill-review"
  && !defined(abortedAt)
  && count(fields[name == "subject" && (value == $subject || value.id == $subject)]) > 0
] | order(_createdAt desc)[0]{currentStage, currentStageTitle}`

type Review = {currentStage: string; currentStageTitle?: string} | null

/** Live-reads the stage of the newest skill review of a skill. `undefined` while loading. */
function useLatestReview(documentId: string): Review | undefined {
  const client = useClient({apiVersion: '2025-02-19'})
  const [review, setReview] = useState<Review | undefined>(undefined)

  useEffect(() => {
    const params = {tag: partition, subject: `dataset:${projectId}:${dataset}:${documentId}`}
    let cancelled = false
    const refetch = () =>
      client.fetch<Review, Record<string, string>>(LATEST_REVIEW, params).then((result) => {
        if (!cancelled) setReview(result ?? null)
      })
    refetch()
    // Instance documents change as the review moves; refetch on any change to them.
    const subscription = client
      .listen(`*[_type == "sanity.workflow.instance" && tag == $tag]`, params, {visibility: 'query', events: ['mutation']})
      .subscribe(() => refetch())
    return () => {
      cancelled = true
      subscription.unsubscribe()
    }
  }, [client, documentId])

  return review
}

/**
 * Wraps Studio's Publish action: a skill can only be published once its
 * skill review has passed final approval (stage "Ready to publish").
 */
export function gatePublishOnFinalApproval(publish: DocumentActionComponent): DocumentActionComponent {
  const GatedPublish: DocumentActionComponent = (props: DocumentActionProps) => {
    const original = publish(props)
    const review = useLatestReview(props.id)
    if (!original || review?.currentStage === READY_STAGE) return original

    const title =
      review === undefined
        ? 'Checking the skill review…'
        : review === null
          ? 'Publishing needs a skill review that has passed final approval. Start one from the workflow strip.'
          : `Publishing unlocks after final approval. This skill's review is in “${review.currentStageTitle ?? STAGE_TITLES[review.currentStage] ?? review.currentStage}”.`

    return {...original, disabled: true, title, onHandle: () => {}}
  }
  GatedPublish.action = publish.action
  GatedPublish.displayName = 'GatedPublish'
  return GatedPublish
}
