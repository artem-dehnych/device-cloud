locals {
  bootstrap = data.terraform_remote_state.bootstrap.outputs

  # Plain configuration, not secrets: none of these grants access by itself.
  actions_variables = {
    GCP_PROJECT_ID         = local.bootstrap.project_id
    GCP_PROJECT_NUMBER     = local.bootstrap.project_number
    BUDGET_ID              = local.bootstrap.budget_id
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
  #  - infra changes real infrastructure: main only.
  #  - tf-plan is read-only and exists to review a change before it is
  #    merged, so it may run from a pull request branch.
  environments = {
    infra                              = { main_only = true }
    (local.bootstrap.plan_environment) = { main_only = false }
  }
}

resource "github_actions_variable" "this" {
  for_each = local.actions_variables

  repository    = github_repository.this.name
  variable_name = each.key
  value         = each.value
}

resource "github_repository_environment" "gated" {
  for_each = local.environments

  repository  = github_repository.this.name
  environment = each.key

  reviewers {
    users = [data.github_user.owner.id]
  }

  dynamic "deployment_branch_policy" {
    for_each = each.value.main_only ? [1] : []
    content {
      protected_branches     = false
      custom_branch_policies = true
    }
  }
}

resource "github_repository_environment_deployment_policy" "main_only" {
  for_each = { for name, settings in local.environments : name => settings if settings.main_only }

  repository     = github_repository.this.name
  environment    = github_repository_environment.gated[each.key].environment
  branch_pattern = "main"
}

# Not a credential: it only identifies the billing account in the budget's
# resource name. Stored as a secret so that it stays out of logs.
resource "github_actions_secret" "billing_account_id" {
  repository      = github_repository.this.name
  secret_name     = "BILLING_ACCOUNT_ID"
  plaintext_value = var.billing_account_id
}

# The agent workflow opens its pull request with the job token, which GitHub
# forbids by default. The one setting that allows it also allows a workflow
# to approve pull requests; the main-approval ruleset closes that by counting
# only a code owner's approval. Tokens stay read-only unless a job asks for more.
resource "github_workflow_repository_permissions" "this" {
  repository                   = github_repository.this.name
  default_workflow_permissions = "read"
  # Never on without the ruleset that makes a workflow's approval worthless.
  can_approve_pull_request_reviews = var.enable_rulesets
}
