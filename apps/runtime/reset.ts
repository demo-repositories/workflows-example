/**
 * Clears every workflow instance in the demo partition and drops skill
 * drafts, so a rehearsal can start from a clean slate. Run `pnpm seed`
 * afterwards to restore the original content.
 */
import {createClient} from '@sanity/client'
import {WORKFLOW_INSTANCE_TYPE} from '@sanity/workflows'
import {dataset, partition, projectId} from '@demo/workflows'

const token = process.env.SANITY_AUTH_TOKEN ?? process.env.SANITY_WRITE_TOKEN ?? process.env.SANITY_RUNTIME_TOKEN
if (!token) throw new Error('Set SANITY_AUTH_TOKEN, SANITY_WRITE_TOKEN or SANITY_RUNTIME_TOKEN.')
const client = createClient({projectId, dataset, apiVersion: '2025-02-19', token, useCdn: false})

const instances = await client.fetch<string[], Record<string, string>>(`*[_type == $type && tag == $tag]._id`, {type: WORKFLOW_INSTANCE_TYPE, tag: partition})
const drafts = await client.fetch<string[]>(`*[_type in ["skill", "module"] && _id in path("drafts.**")]._id`)
const tx = client.transaction()
for (const id of [...instances, ...drafts]) tx.delete(id)
if (instances.length + drafts.length > 0) await tx.commit()
console.log(`Deleted ${instances.length} workflow instance(s) and ${drafts.length} draft(s).`)
