import {partition, workflowResource} from '@demo/workflows'
import {useWorkflowEngine} from '@sanity/workflows-ui/sdk'

/** The same workflow resource and partition the definitions deploy to. */
export function useSkillReviewEngine() {
  return useWorkflowEngine({workflowResource, partition})
}
