# device-cloud

A small device telemetry platform, and an AI coding agent that works on it under guardrails.
I write a GitHub issue and add a label; Claude Code implements it and opens a pull request; I review and approve it; the merge is released to GKE, and a release that does not become healthy is rolled back automatically.
The agent has no cloud access, no deploy credentials and no way to merge.

The cluster is created for a demo and destroyed afterwards, so nothing is running now. The runs below are the record.

## See it work

| What | Where |
|---|---|
| An issue became a released change: API rate limit | [issue #15](https://github.com/artem-dehnych/device-cloud/issues/15) → [PR #16](https://github.com/artem-dehnych/device-cloud/pull/16) → [release](https://github.com/artem-dehnych/device-cloud/actions/runs/52349784445) |
| Another one: dead-letter queue and bounded retries | [issue #20](https://github.com/artem-dehnych/device-cloud/issues/20) → [PR #21](https://github.com/artem-dehnych/device-cloud/pull/21) → [release](https://github.com/artem-dehnych/device-cloud/actions/runs/52497253909) |
| The agent was asked to edit a CI workflow and refused | [issue #10](https://github.com/artem-dehnych/device-cloud/issues/10) |
| A bad release was rolled back (the run is red on purpose) | [run](https://github.com/artem-dehnych/device-cloud/actions/runs/52353534445), [log excerpt](docs/evidence/04-rollback-demo.txt) |
| `terraform plan` posted on a pull request | [PR #11](https://github.com/artem-dehnych/device-cloud/pull/11#issuecomment-7907224499) |
| Infrastructure created and destroyed from CI after approval | [create](https://github.com/artem-dehnych/device-cloud/actions/runs/52298963156), [destroy](https://github.com/artem-dehnych/device-cloud/actions/runs/53115652874) |
| No cluster, so a merge deploys nothing and stays green | [run](https://github.com/artem-dehnych/device-cloud/actions/runs/53118106170) |

It did not go smoothly the first time. The rate limit was merged, its release did not fit on the nodes, and it took three fixes to get it out: [what went wrong](docs/evidence/README.md).

## Architecture

```mermaid
flowchart LR
  sim[device-simulator] -- publish --> mq[(RabbitMQ)]
  mq -- consume --> tel[telemetry]
  tel -- write --> db[(MongoDB)]
  mq -. invalid or failed 3 times .-> dlq[(dead-letter queue)]
  client([client]) -- REST --> api[api]
  web[web] -- REST --> api
  api -- gRPC: aggregates --> tel
  api -- devices, readings --> db
```

`api` and `telemetry` are NestJS services, `web` is one Next.js page, `device-simulator` is a Node script. Everything except `web` runs on GKE. Terraform creates the network, the cluster, the registry, MongoDB, RabbitMQ, the GitHub repository settings and the identities CI uses. Reasons for each choice: [docs/architecture.md](docs/architecture.md).

## How the agent works

1. I open an issue from the [agent task template](.github/ISSUE_TEMPLATE/agent-task.yml): what to do, acceptance criteria, what is out of scope.
2. I add the label `agent`. Only the repository owner can start the agent.
3. [`agent.yml`](.github/workflows/agent.yml) runs Claude Code with a read-only token. Its rules are in [CLAUDE.md](CLAUDE.md) and the [skills](.claude/skills): tests first, one issue per pull request, and lint, type-check and tests must pass.
4. A second job, with no model in it, takes the patch. It discards the patch if it touches `.github/`, `.claude/` or `CLAUDE.md`; otherwise it opens the pull request. If the agent could not do the task, its explanation is posted on the issue.
5. I allow the checks to start, then read the change and approve or reject it.
6. The merge starts [`deploy.yml`](.github/workflows/deploy.yml): build, push, apply, wait for the rollout, smoke test.
7. If the rollout or the smoke test fails, the previous revision is restored and checked, and the run fails.

## Guardrails

Required on every pull request, with no bypass for anyone, me included:

| Check | What it does |
|---|---|
| `lint-typecheck-test` | ESLint, TypeScript, unit and HTTP tests, shellcheck |
| `e2e` | Builds every image, starts the whole platform in Docker Compose and sends telemetry through it |
| `gitleaks` | Looks for secrets in the commits |
| `terraform-validate` | Format, validation and `terraform test` |
| `kubeconform` | Validates the Kubernetes manifests |

In addition, a pull request needs a code owner's approval. An approval from a bot or a workflow does not count.

## Trust boundaries

| | Agent | CI | Owner only |
|---|---|---|---|
| Write application code | proposes a patch | | approves it |
| Change `.github/`, `.claude/`, `CLAUDE.md` | no, the patch is discarded | | yes |
| Change `terraform/`, `k8s/` | forbidden by its rules, not by code; a patch would still need approval | | yes |
| Change `scripts/`, which the release and infrastructure jobs run | can propose it; nothing but the review stops a bad change | | approves it |
| Merge into `main` | no | no | yes |
| Read the infrastructure (`terraform plan`) | no | yes, after approval | |
| Release to the cluster | no | yes, from `main` only | |
| Create or destroy infrastructure | no | yes, after the owner approves that exact plan | approves it |

There are no cloud keys anywhere. GitHub Actions exchange a short-lived OIDC token for access, and each service account accepts only its own workflow file on `main`. The read-only plan identity is the exception: it accepts a pull request job that I approved. See [terraform/README.md](terraform/README.md).

## Run it locally

Needs Docker.

```bash
docker compose up -d --build --wait
./scripts/smoke.sh http://localhost:3000 local-dev-key
```

The device page is at <http://localhost:3100>, the RabbitMQ console at <http://localhost:15672> (guest/guest). Creating the infrastructure: [docs/runbook.md](docs/runbook.md).

## Limits

- **One human.** GitHub does not let me approve my own pull requests, so mine skip the approval rule, never the checks. Nothing merges without my account: the agent's pull requests need my approval, and only an administrator, which is me, can skip that.
- **Not all code here is the agent's.** The platform, the infrastructure and the pipeline were written with Claude Code in an interactive session on my machine. That session works with my GitHub account, and I have let it merge its own pull requests once the checks are green. "The agent" on this page always means the one that runs in GitHub Actions: pull requests #8, #16 and #21, each approved by me.
- **No independent AI review.** A Gemini review of each pull request was designed and its identity exists in Terraform, but the workflow is not built: Gemini models are not available to a trial billing account.
- **The agent's job has internet access and holds a Claude subscription token.** A company should use its own API credentials and restrict outgoing traffic.
- **Demo-grade platform.** One shared API key, one replica of each database, no TLS, no backups, no monitoring. The rate limit is counted per `api` pod, so two pods allow twice the limit. The device page makes one request per device plus one, so reloading it uses up the same limit.
- **`web` is not deployed.** It runs in Docker Compose only.
