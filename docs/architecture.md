# Architecture decisions

Each section is one decision and the reason for it.

## Platform

**Two services instead of one.** `telemetry` owns the write path and can fall behind or restart without taking the API down; messages wait in the queue. The cost is a network call for aggregates, which is why `api` stays ready when `telemetry` is down and only the aggregate route answers 503.

**RabbitMQ between devices and storage.** Messages are acknowledged by hand, after the write. An invalid message goes straight to the dead-letter queue; a failed write is retried, three attempts in total. The copy is published and confirmed by the broker before the original is acknowledged, so a crash can duplicate a message but not lose it.

**gRPC only between services.** The `.proto` file is the contract of an internal call. Clients get REST.

**`api` reads the telemetry collection directly.** Lists of readings come from MongoDB, aggregates from `telemetry`. This shares a schema between two services, which a larger system should avoid; here it saves a second gRPC method.

**Databases inside the cluster.** One replica each, with a small disk, created by Terraform as plain resources. Managed services would be the choice for production; for a demo that lives a few days they cost more and show less.

**`web` renders on the server.** The API key stays on the server. The `e2e` check looks for it in the page and in the build.

## Agent

**Two jobs: one thinks, one publishes.** The job that runs the model has a read-only repository token and no OIDC token, so it cannot push and cannot reach GCP. Its output is a patch file. The job that can push runs no model and does not execute anything from the patch.

**The path check is code, not a prompt.** `CLAUDE.md` tells the agent not to touch the pipeline. The publish job enforces it with a `grep` for `.github/`, `.claude/` and `CLAUDE.md`. For `terraform/` and `k8s/` there is only the rule and the review. In the one test so far (issue #10) the agent refused by itself, so the `grep` has not been triggered by a real run.

**Checks wait for a click.** GitHub does not start workflows for a pull request opened with a workflow token until a maintainer allows it. I kept that instead of giving the agent a stronger token.

**Retry is a manual run.** Re-adding the label to restart a failed run hides what happened. `agent.yml` takes an issue number instead, and never overwrites an existing branch.

## Delivery

**Plain manifests with Kustomize.** Three small deployments do not need Helm. The release script generates an overlay with the image tags.

**Rollback is part of the release script.** `scripts/deploy.sh` records the revisions, applies, waits, runs the smoke test, and on failure restores only the deployments it changed. Then it runs the smoke test again, because a rollback that is not verified is a guess.

**A missing cluster is not an error.** The cluster exists only for demos. Without it `deploy.yml` prints a notice and succeeds.

**`api` is replaced with a surge, the others in place.** Two `e2-medium` nodes have little room after the GKE system pods. Only `api` serves users, so only `api` gets an extra pod during a release; `telemetry` and `simulator` stop first and start again. Messages wait in the queue meanwhile.

## Infrastructure

**Four Terraform stacks.** They differ in who may apply them. `bootstrap` and `github` hold the trust itself (identities, rulesets), so I apply them from my machine and no repository-admin token is stored in CI. `platform` and `cluster` are applied by CI after approval.

**The approved plan is the applied plan.** `infra.yml` shows the plan and waits. After the approval it plans again and compares digests; if anything changed, it stops. The plan file itself is never uploaded, because it contains generated passwords and the repository is public.

**Plan identity bound to an environment.** A plan is useful before the merge, so it cannot require a workflow file on `main`. It is bound to the `tf-plan` environment instead: GitHub puts the environment name into the token only for a job that runs there, and such a job waits for my approval. The identity is read-only and cannot read the state of the `cluster` stack, where the passwords are.

**Two spot nodes, no load balancer, no NAT.** This is the cheapest cluster that shows a real rollout. The services are reached through a port-forward. A budget alert and quota limits (8 vCPU, 4 addresses, no GPU) cap a mistake.
