# Modern Classrooms × Sanity: skill review workflows

Sample code for the Dec 8, 2026 workflows session. It models the review chain Hunter shared, on **Sanity Workflows 0.40.0**, and runs entirely in tests: no Sanity project or network needed.

```bash
npm install
npm test          # 10 tests, in-memory engine
npm run typecheck
```

## What's here

| Path | What it shows |
| --- | --- |
| `workflows/skill-review.ts` | Your four steps as a definition: generation and author review → peer review → content-lead review → final approval → ready to publish. Send-backs carry comments; roles gate every action; a guard locks the skill during final approval; one open review per skill. |
| `workflows/module-review.ts` | **Subworkflows**: a module spawns one `skill-review` per skill, waits for every one to finish, then asks the content lead for a module sign-off. |
| `effects/generate-skill.ts` | **Effects**: `request-generation` queues `skill.generate`, whose handler submits a request to your GenAI pipeline. The pipeline still never writes to Sanity. |
| `webhooks/genai-callback.ts` | The pipeline's webhook stores the result on the skill draft, then fires `record-generation` with a robot token (`genai-pipeline` role). |
| `app/src/` | **App SDK**: a review queue grouped by stage and a review panel whose buttons come from the engine's evaluation, so the UI never hard-codes who may do what. |
| `test/` | **Test bench**: happy path, every send-back, role checks, the claim rule, the guard, single-review-per-skill, and the module fan-out. |
| `sanity.workflow.ts` | Deployment for project `6jp82t8l`: a `workflows` dataset for instances, partition `dev`, reader model 14. |

## Roles to create

Create these custom roles in the project and assign people to them:

- `content-author`: starts reviews, generates and regenerates, hands off to peer review, requests lead review
- `peer-reviewer`: claims a peer review, approves or sends back with comments
- `content-lead`: approves and requests final approval, or rejects with comments; signs off modules
- `final-approver`: approves for publication, or rejects with comments
- `genai-pipeline`: a robot token used only by the webhook receiver

Engine role checks decide which actions people are offered. They are advisory: only dataset access control is enforced by the Content Lake for every client. Keep write access to published curriculum limited to the roles that should have it.

## Try it against your project

1. Upgrade to Workflows 0.40 (Studio 6.24+; all `@sanity/workflows*` packages on the same version).
2. Create a `workflows` dataset, or change `workflowResource` in `sanity.workflow.ts`.
3. `npx sanity login`, then `npm run deploy:check` and `npm run deploy`.
4. `npm run generate:functions` to generate the drain and heartbeat Functions, and point the generated `skill.generate` stub at `effects/generate-skill.ts`.
5. Mount `ReviewQueue` in your CAP app, or add the Studio plugin (`@sanity/workflows-ui/studio-plugin`) for Studio users.

Hold Studio v7 on any studio running the Workflows plugin until Workflows 0.41, which adds the v7 peer range.

## Docs

- [Workflows overview](https://www.sanity.io/docs/workflows/introduction) · [Cookbook](https://www.sanity.io/docs/workflows/cookbook) · [0.40 upgrade guide](https://www.sanity.io/docs/workflows/upgrade)
- [Subworkflows](https://www.sanity.io/docs/workflows/subworkflows) · [Effects and runtimes](https://www.sanity.io/docs/workflows/effects-and-runtimes) · [Guards](https://www.sanity.io/docs/workflows/guards)
- [App SDK adapter](https://www.sanity.io/docs/workflows/app-sdk) · [Test your workflows](https://www.sanity.io/docs/workflows/testing)

Workflows is in early access; breaking changes can land before 1.0.
