# Infrastructure

Everything in GCP and the GitHub repository settings is managed here, with two exceptions made by hand: the
GCP project and its link to a billing account. The budget and the quota limits were first created by hand and
then imported.

| Stack | What it owns | Applied by |
|---|---|---|
| `bootstrap` | Terraform state buckets, enabled APIs, Workload Identity Federation for GitHub Actions, service accounts and their roles, the budget and compute quotas | the owner, locally |
| `github` | repository settings, rulesets, labels, Actions variables, environments | the owner, locally |
| `platform` | network, GKE cluster, Artifact Registry | the `infra` workflow, after approval |
| `cluster` | namespace, MongoDB, RabbitMQ, application secrets | the `infra` workflow, after approval |

## Running a stack locally

Each stack keeps its state in a GCS bucket. The bucket name is not committed; pass it at init:

```bash
cd terraform/bootstrap
cp terraform.tfvars.example terraform.tfvars   # fill in; the file is git-ignored
terraform init -backend-config="bucket=<project-id>-tfstate"
terraform plan -out=bootstrap.tfplan
terraform apply bootstrap.tfplan               # apply exactly what was reviewed
```

## Identities

No service account key exists. GitHub Actions exchange a short-lived OIDC token for access, and the
identity provider accepts a token only from this repository. Each service account can be used by exactly
one workflow file on `main`, except `gh-plan`: it can be used from a pull request, but only by a job in the
`tf-plan` environment, which waits for the owner's approval.

| Service account | Workflow | Can do |
|---|---|---|
| `gh-gemini` | `ai-review.yml`, not built yet | call Vertex AI |
| `gh-plan` | `tf-plan.yml`, after approval | read the project, its IAM policies, the budget and the main state bucket |
| `gh-deploy` | `deploy.yml` | push images, deploy to the cluster |
| `gh-infra` | `infra.yml` | manage compute, GKE and Artifact Registry; write state |
| `gke-nodes` | (the cluster nodes) | pull images, write logs and metrics |
