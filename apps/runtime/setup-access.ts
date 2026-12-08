/**
 * Sets up project access for the demo (idempotent):
 *
 *   1. Custom roles (when the plan allows them) the workflow definitions name: content-author,
 *      peer-reviewer, content-lead, final-approver (people) and genai-pipeline
 *      (robots). Each copies the Editor role's content permissions, because
 *      the engine writes workflow instances as the acting user.
 *   2. CORS origins for the local Studio and SDK app, with credentials.
 *   3. A genai-pipeline robot token, appended to the repo's .env as
 *      SANITY_RUNTIME_TOKEN (skipped when one is already set).
 *
 * Needs an admin token in SANITY_AUTH_TOKEN, e.g.
 *   SANITY_AUTH_TOKEN=$(npx sanity debug --secrets | awk '/Auth token/ {print $NF}') pnpm setup:access
 *
 * Inviting demo users is a separate step (`sanity users invite`), because it
 * sends email.
 */
import {appendFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'

import {projectId} from '@demo/workflows'

const token = process.env.SANITY_AUTH_TOKEN
if (!token) {
  console.error('Set SANITY_AUTH_TOKEN to a project administrator token (see the comment at the top of this file).')
  process.exit(1)
}

const ACCESS = `https://api.sanity.io/v2025-07-11/access/project/${projectId}`
const PROJECTS = `https://api.sanity.io/v2021-06-07/projects/${projectId}`
const ORIGINS = ['http://localhost:3333', 'http://localhost:3334']

type Permission = {name: string; action: string; params: Record<string, unknown>}
type Role = {name: string; permissions: Permission[]}

async function api<T>(method: string, url: string, body?: unknown): Promise<T> {
  const response = await fetch(url, {
    method,
    headers: {authorization: `Bearer ${token}`, 'content-type': 'application/json'},
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await response.text()
  if (!response.ok) throw new Error(`${method} ${url} → ${response.status}: ${text.slice(0, 400)}`)
  return (text ? JSON.parse(text) : null) as T
}

const ROLES = [
  {name: 'content-author', title: 'Content author', description: 'Starts skill reviews, generates content, hands off to review.', people: true},
  {name: 'peer-reviewer', title: 'Peer reviewer', description: 'Claims peer reviews; approves or sends back with comments.', people: true},
  {name: 'content-lead', title: 'Content lead', description: 'Approves or rejects after peer review; signs off modules.', people: true},
  {name: 'final-approver', title: 'Final approver', description: 'Approves skills for publication or rejects with comments.', people: true},
  {name: 'genai-pipeline', title: 'GenAI pipeline', description: 'Robot role for the GenAI pipeline webhook and the demo runtime.', people: false},
]

// 1. Roles
const listed = await api<Role[] | {data: Role[]}>('GET', `${ACCESS}/roles`)
const roles = Array.isArray(listed) ? listed : listed.data
const editor = roles.find((role) => role.name === 'editor')
if (!editor) throw new Error('Could not find the built-in editor role to copy permissions from.')
const permissions = editor.permissions
  .filter((permission) => permission.name !== 'sanity-project-functions')
  .map(({name, action, params}) => ({name, action, params}))

// Without custom roles (no advanced roles management on the plan), the
// definitions' DEMO_ROLE_ALIASES map the workflow roles onto built-in ones and
// the robot token uses `developer`.
let customRoles = true
for (const role of ROLES) {
  if (roles.some((existing) => existing.name === role.name)) {
    console.log(`role ${role.name}: exists`)
    continue
  }
  try {
    await api('POST', `${ACCESS}/roles`, {
      name: role.name,
      title: role.title,
      description: role.description,
      appliesToUsers: role.people,
      appliesToRobots: !role.people,
      permissions,
    })
    console.log(`role ${role.name}: created`)
  } catch (error) {
    if (!String(error).includes('advancedRolesManagement')) throw error
    customRoles = false
    console.log('custom roles: not available on this plan; using built-in roles via DEMO_ROLE_ALIASES')
    break
  }
}

// 2. CORS
const cors = await api<{origin: string}[]>('GET', `${PROJECTS}/cors`)
for (const origin of ORIGINS) {
  if (cors.some((entry) => entry.origin === origin)) {
    console.log(`cors ${origin}: exists`)
    continue
  }
  await api('POST', `${PROJECTS}/cors`, {origin, allowCredentials: true})
  console.log(`cors ${origin}: added`)
}

// 3. Robot token for the local runtime
if (process.env.SANITY_RUNTIME_TOKEN) {
  console.log('robot token: SANITY_RUNTIME_TOKEN already set, skipping')
} else {
  const created = await api<{key: string}>('POST', `${PROJECTS}/tokens`, {
    label: 'Workflows demo runtime (genai-pipeline)',
    roleName: customRoles ? 'genai-pipeline' : 'developer',
  })
  const envPath = fileURLToPath(new URL('../../.env', import.meta.url))
  appendFileSync(envPath, `\nSANITY_RUNTIME_TOKEN=${created.key}\n`)
  console.log('robot token: created and written to .env as SANITY_RUNTIME_TOKEN')
}
