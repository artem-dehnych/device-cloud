data "terraform_remote_state" "bootstrap" {
  backend = "gcs"

  config = {
    bucket = var.tfstate_bucket
    prefix = "bootstrap"
  }
}

data "github_user" "owner" {
  username = var.github_owner
}

resource "github_repository" "this" {
  name        = var.repository_name
  description = "A device telemetry platform operated by an AI agent under guardrails: Issue to deployed change on GKE, all infrastructure in Terraform."
  visibility  = "public"

  has_issues   = true
  has_wiki     = false
  has_projects = false

  allow_squash_merge     = true
  allow_merge_commit     = false
  allow_rebase_merge     = false
  delete_branch_on_merge = true

  security_and_analysis {
    secret_scanning {
      status = "enabled"
    }
    secret_scanning_push_protection {
      status = "enabled"
    }
  }
}

resource "github_repository_vulnerability_alerts" "this" {
  repository = github_repository.this.name
  enabled    = true
}

# The owner adds this label to an Issue to hand it to the coding agent.
resource "github_issue_label" "agent" {
  repository  = github_repository.this.name
  name        = "agent"
  color       = "5319e7"
  description = "Hand this issue to the coding agent"
}
