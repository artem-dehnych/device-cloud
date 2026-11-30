locals {
  bootstrap = data.terraform_remote_state.bootstrap.outputs

  # Plain configuration, not secrets: none of these grants access by itself.
  actions_variables = {
    GCP_PROJECT_ID         = local.bootstrap.project_id
    GCP_REGION             = local.bootstrap.region
    GCP_ZONE               = "${local.bootstrap.region}-a"
    GKE_CLUSTER            = "device-cloud"
    AR_REPOSITORY          = "device-cloud"
    WIF_PROVIDER           = local.bootstrap.workload_identity_provider
    SA_GEMINI              = local.bootstrap.sa_gemini_email
    SA_PLAN                = local.bootstrap.sa_plan_email
    SA_DEPLOY              = local.bootstrap.sa_deploy_email
    SA_INFRA               = local.bootstrap.sa_infra_email
    SA_NODES               = local.bootstrap.sa_nodes_email
    TFSTATE_BUCKET         = local.bootstrap.tfstate_bucket
    TFSTATE_CLUSTER_BUCKET = local.bootstrap.tfstate_cluster_bucket
    CLAUDE_MODEL           = var.claude_model
    GEMINI_MODEL           = var.gemini_model
  }

  # Jobs in these environments wait for the owner's approval.
  environments = ["tf-plan", "infra"]
}

resource "github_actions_variable" "this" {
  for_each = local.actions_variables

  repository    = github_repository.this.name
  variable_name = each.key
  value         = each.value
}

resource "github_repository_environment" "gated" {
  for_each = toset(local.environments)

  repository  = github_repository.this.name
  environment = each.value

  reviewers {
    users = [data.github_user.owner.id]
  }

  # Only workflows running from main may use these environments.
  deployment_branch_policy {
    protected_branches     = false
    custom_branch_policies = true
  }
}

resource "github_repository_environment_deployment_policy" "main_only" {
  for_each = toset(local.environments)

  repository     = github_repository.this.name
  environment    = github_repository_environment.gated[each.key].environment
  branch_pattern = "main"
}
