/**
 * Seeds one module, "Linear Equations", with three skills, plus one
 * standalone skill for the solo walkthrough. Idempotent: fixed
 * ids, createOrReplace. Uses SANITY_WRITE_TOKEN, or falls back to the runtime
 * token.
 */
import {createClient} from '@sanity/client'
import {dataset, projectId} from '@demo/workflows'

const token = process.env.SANITY_WRITE_TOKEN ?? process.env.SANITY_RUNTIME_TOKEN
if (!token) {
  console.error('Set SANITY_WRITE_TOKEN (an Editor token) in .env to seed.')
  process.exit(1)
}
const client = createClient({projectId, dataset, apiVersion: '2025-02-19', token, useCdn: false})

const block = (key: string, text: string) => ({
  _type: 'block',
  _key: key,
  style: 'normal',
  markDefs: [],
  children: [{_type: 'span', _key: `${key}s`, text, marks: []}],
})

const skills = [
  {
    _id: 'skill-one-step-equations',
    title: 'One-step equations',
    body: [block('b1', 'Solve equations like x + 4 = 9 and 3x = 12 using one inverse operation.')],
    objectives: ['Identify the inverse operation', 'Solve one-step equations with integers'],
  },
  {
    _id: 'skill-two-step-equations',
    title: 'Two-step equations',
    body: [block('b1', 'Solve equations like 2x + 3 = 11 by undoing addition, then multiplication.')],
    objectives: ['Undo operations in reverse order', 'Check a solution by substitution'],
  },
  {
    _id: 'skill-variables-both-sides',
    title: 'Variables on both sides',
    body: [block('b1', 'Solve equations like 5x − 2 = 3x + 6 by collecting variable terms on one side.')],
    objectives: ['Collect like terms across the equals sign', 'Recognise no-solution and infinite-solution cases'],
  },
]

// Not in the module: the solo skill-review walkthrough uses this one, so the
// module fan-out never collides with it (one open review per skill).
const standalone = {
  _id: 'skill-graphing-linear-equations',
  title: 'Graphing linear equations',
  body: [block('b1', 'Plot y = mx + b using the y-intercept and the slope.')],
  objectives: ['Identify slope and intercept from an equation', 'Graph a line from slope-intercept form'],
}

const tx = client.transaction()
for (const skill of [...skills, standalone]) {
  tx.createOrReplace({_type: 'skill', ...skill})
  tx.delete(`drafts.${skill._id}`)
}
tx.createOrReplace({
  _id: 'module-linear-equations',
  _type: 'module',
  title: 'Linear Equations',
  skills: skills.map((skill) => ({_type: 'reference', _ref: skill._id, _key: skill._id})),
})
await tx.commit()
console.log(`Seeded module "Linear Equations" (${skills.length} skills) and "${standalone.title}" into ${projectId}/${dataset}.`)
