# Modern Classrooms × Sanity: skill review workflows

The demo for the Dec 8, 2026 workflows session, on **Sanity Workflows 0.40.0**. One pnpm workspace runs a Studio with the Workflows plugin and Modern Classrooms' own App SDK review queue side by side. A local runtime plays the GenAI pipeline. Everything points at project **tuepmrvp** / dataset `production`.

```bash
pnpm install
pnpm dev          # Studio :3333 · SDK app :3334 · local runtime
pnpm test         # 10 tests, in-memory engine, no network
```

## What's here

| Path | What it shows |
| --- | --- |
| `packages/workflows/workflows/skill-review.ts` | The four-step chain: generation and author review → peer review → content-lead review → final approval → ready to publish. Send-backs carry comments, roles gate every action, a guard locks the skill during final approval, and a skill can only have one open review. |
| `packages/workflows/workflows/module-review.ts` | **Subworkflows**: a module spawns one `skill-review` per skill, waits for all of them, then asks the content lead to sign off the module. |
| `packages/workflows/effects/` | **Effects**: `generate-skill.ts` is the production handler, which submits to the GenAI pipeline. `demo-generate.ts` is the stand-in the local runtime uses. |
| `packages/workflows/webhooks/genai-callback.ts` | The pipeline's webhook stores the result on the skill draft, then fires `record-generation` as a robot. |
| `packages/workflows/src/config.ts` | One source for org, project, dataset, workflow resource and partition. |
| `apps/studio` | Studio v6 with `skill`/`module` schemas and `workflowsStudioPlugin`: the strip above the form, the inspector, the Workflows view and the Workflows tool. |
| `apps/app` | **App SDK**: the CAP review queue, grouped by stage. Its buttons come from the engine's evaluation, so the UI never hard-codes who may do what. |
| `apps/runtime` | The local runtime (ticks instances, drains effects, fakes the pipeline), plus `seed`, `reset`, `smoke` and `setup:access`. |

## Roles on the demo project

tuepmrvp has custom project roles (created by `pnpm setup:access`), and the definitions route work to them by name:

| Workflow role | Who on tuepmrvp |
| --- | --- |
| content-author | the presenter (also administrator) |
| peer-reviewer | you+peer@ (browser profile 2) |
| content-lead, final-approver | you+lead@ (browser profile 3) |
| genai-pipeline | robot token used by the local runtime |

Each custom role copies the Editor role's content permissions, because the engine writes workflow instances as the acting user. On a project without custom roles (they need advanced roles management), deploy `defineSkillReview(BUILT_IN_ROLES)` and `defineModuleReview(BUILT_IN_ROLES)` in `packages/workflows/sanity.workflow.ts` instead; that maps the workflow roles onto administrator, editor and developer.

Engine role checks decide which actions people are offered. They are advisory: only dataset access control is enforced by the Content Lake for every client.

## Setup (already done on tuepmrvp)

```bash
cp .env.example .env
SANITY_AUTH_TOKEN=$(npx sanity debug --secrets | awk '/Auth token/ {print $NF}') pnpm setup:access   # CORS + robot token
pnpm deploy:check && SANITY_AUTH_TOKEN=... pnpm deploy                                             # definitions
pnpm seed                                                                                           # content
```

Rehearse, then clean up with `pnpm reset && pnpm seed`. `pnpm smoke` (with `pnpm dev:runtime` running and `SANITY_AUTH_TOKEN` set) checks generation and module fan-out against the live project.

## Run-of-show

Before the session, run `pnpm reset && pnpm seed`, then `pnpm dev`. Open the Studio (localhost:3333) and the app (the dashboard link `pnpm dev` prints) in the matching browser profiles.

1. **Author in Studio.** Open *Graphing linear equations* and start **Skill review** from the strip. Click **Generate**. About 4 seconds later the runtime "pipeline" fills the draft, and **Send to peer review** lights up. Send it.
2. **Peer in the app.** The queue shows it under Peer review. **Take this review**, then **Send back to author** with a comment. The comment shows up in the Author's Studio, and the review is back in Generation.
3. **Go around again**: Generate → Send to peer review → peer **Looks good** → author **Request lead review** → lead **Approve and request final approval**.
4. **The guards.** At any point before this, Studio's **Publish** button on the skill is disabled, and its tooltip names the stage the review is in. While it's in Final approval, try editing the title in Studio: it's locked. Final approver **Approve for publication** → Ready to publish, and **Publish** unlocks.
5. **Subworkflows.** In Studio, open the *Linear Equations* module and start **Module review**. Three child skill reviews appear in the app's queue ("Part of a module review") and in the Workflows tool.
6. **Fallback**: `pnpm test` runs the whole flow in memory.

Gotchas:

- Publishing a skill in Studio is gated by `apps/studio/actions/gatedPublish.ts`: it stays disabled until the skill's newest review reaches Ready to publish. The gate is a Studio UI rule, not a dataset permission, so API writes can still publish.
- A skill can only have one open review. If a rehearsal leaves a review open on a module's skill, the module fan-out is blocked until you run `pnpm reset`. That's why the solo walkthrough uses *Graphing linear equations*, which isn't in the module.
- Hold Studio v7 on any studio running the Workflows plugin until Workflows 0.41.

## Production path for Modern Classrooms

1. Use a dedicated `workflows` dataset for instances (`workflowResource` in `src/config.ts`, plus the plugin's `workflowResource` option).
2. Create the custom roles and deploy `ROLES` definitions.
3. Replace the local runtime with generated Functions: run `pnpm --filter @demo/workflows exec sanity-workflows blueprints generate`, then point the `skill.generate` stub at `effects/generate-skill.ts`.

## Docs

- [Studio plugin](https://www.sanity.io/docs/workflows/studio-plugin) · [Workflows overview](https://www.sanity.io/docs/workflows/introduction) · [0.40 upgrade guide](https://www.sanity.io/docs/workflows/upgrade)
- [Subworkflows](https://www.sanity.io/docs/workflows/subworkflows) · [Effects and runtimes](https://www.sanity.io/docs/workflows/effects-and-runtimes) · [Guards](https://www.sanity.io/docs/workflows/guards)
- [App SDK adapter](https://www.sanity.io/docs/workflows/app-sdk) · [Test your workflows](https://www.sanity.io/docs/workflows/testing)

Workflows is in early access; breaking changes can land before 1.0.
