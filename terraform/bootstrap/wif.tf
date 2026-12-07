locals {
  # Token subject of a job that runs in the `tf-plan` environment.
  plan_environment = "tf-plan"
  plan_subject     = "${var.github_oidc_subject_prefix}:environment:${local.plan_environment}"
}

# GitHub Actions authenticate with short-lived OIDC tokens. No service
# account key exists anywhere.
resource "google_iam_workload_identity_pool" "github" {
  workload_identity_pool_id = "github"
  display_name              = "GitHub Actions"

  depends_on = [google_project_service.enabled]
}

resource "google_iam_workload_identity_pool_provider" "github" {
  workload_identity_pool_id          = google_iam_workload_identity_pool.github.workload_identity_pool_id
  workload_identity_pool_provider_id = "github-oidc"
  display_name                       = "GitHub OIDC"

  oidc {
    issuer_uri = "https://token.actions.githubusercontent.com"
  }

  attribute_mapping = {
    "google.subject"       = "assertion.sub"
    "attribute.repository" = "assertion.repository"
    "attribute.workflow"   = "assertion.job_workflow_ref"
  }

  # Only this repository, and then one of two things must hold:
  #  - the workflow file is the one on main (a workflow edited on a branch
  #    cannot authenticate), or
  #  - the job runs in the approval-gated `tf-plan` environment. GitHub puts
  #    the environment into the token subject only for such a job, so a
  #    workflow that drops the environment to skip the approval loses access.
  attribute_condition = join(" && ", [
    "assertion.repository == \"${var.github_repository}\"",
    "(assertion.job_workflow_ref.endsWith(\"@refs/heads/main\") || assertion.sub == \"${local.plan_subject}\")",
  ])
}
