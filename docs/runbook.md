# Runbook

`infra` and `deploy` are GitHub Actions workflows: *Actions → name → Run workflow*. Runs that change infrastructure wait for the owner's approval.

## Once per project

The GCP project and its link to a billing account are created by hand. Then:

1. Apply `terraform/bootstrap`, then `terraform/github`, from your machine. See [terraform/README.md](../terraform/README.md).
2. Add the agent's token without putting it into Terraform state: `gh secret set CLAUDE_CODE_OAUTH_TOKEN`.

## Create

1. Run `infra` with `apply` and `platform`. Read the plan in the run summary, then approve. About 7 minutes.
2. Run `infra` with `apply` and `cluster`. Read, approve.
3. Run `deploy`. Later merges that change the application deploy by themselves.

From this point the cluster costs money. Destroy it when the demo is over.

## Look inside

```bash
gcloud container clusters get-credentials device-cloud --zone us-central1-a --project <project-id>
kubectl -n device-cloud get pods
kubectl -n device-cloud port-forward service/api 8080:80
```

## Roll back

A failed release rolls back by itself. The last line of the run says what happened:

| Last line | Meaning |
|---|---|
| `ROLLED BACK to revision N` | The previous release is back and passed the smoke test |
| `ROLLED BACK to revision N, but it is NOT healthy` | Look at the pods and the events printed above it |
| `FIRST RELEASE FAILED: nothing to roll back to` | There was no previous release |

To undo a release that was healthy but wrong, revert the pull request. If that is too slow:

```bash
kubectl -n device-cloud rollout undo deployment/api
```

The next merge releases `main` again, so revert the change there too.

To demonstrate a rollback, run `deploy` with `simulate_failure`. The run is expected to fail.

## Messages in the dead-letter queue

`telemetry.ingest.dlq` holds messages that were invalid or failed three times. The header `x-dead-letter-reason` says why. Nothing reads this queue automatically.

## Destroy

1. Run `infra` with `destroy` and `all`. Read both plans, approve. About 12 minutes. The order matters and the workflow takes care of it: `cluster` first, then `platform`.
2. Check that nothing was left behind. The disks of MongoDB and RabbitMQ are created by Kubernetes, not by Terraform, and are deleted in the background when the namespace goes; if the cluster disappears first, they stay and cost money.

```bash
gcloud compute disks list --project <project-id>
gcloud container clusters list --project <project-id>
gcloud artifacts repositories list --project <project-id> --location us-central1
```

All three should be empty. `bootstrap` and `github` stay; they cost next to nothing.
