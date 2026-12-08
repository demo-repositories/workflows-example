import {useWorkflowEngine} from '@sanity/workflows-ui/sdk'

import {partition, workflowResource} from '../../sanity.workflow'

/** The same workflow resource and partition the definitions deploy to. */
export function useSkillReviewEngine() {
  return useWorkflowEngine({workflowResource, partition})
}
