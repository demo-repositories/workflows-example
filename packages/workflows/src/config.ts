/**
 * One place for the demo's Sanity coordinates. The Studio, the SDK app, the
 * local runtime and the deploy config all import these, so they can never
 * disagree about where instances live.
 *
 * Content and workflow instances share one dataset for the demo. In
 * production Modern Classrooms may prefer a dedicated `workflows` dataset;
 * change `workflowResource` (and add the plugin's `workflowResource` option).
 */
/** The organization that owns the project; SDK apps belong to an org. */
export const organizationId = 'otbZESKkO'
export const projectId = 'tuepmrvp'
export const dataset = 'production'
export const workflowResource = {type: 'dataset', id: `${projectId}.${dataset}`} as const
export const partition = 'dev'
