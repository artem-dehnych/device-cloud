locals {
  # Must match the job names in .github/workflows/ci.yml.
  required_checks = [
    "lint-typecheck-test",
    "e2e",
    "gitleaks",
    "terraform-validate",
    "kubeconform",
  ]

  # GitHub's fixed ID of the "admin" repository role.
  repository_admin_role_id = 5
}

# Ruleset A: nobody bypasses this, the owner included. Every change to main
# goes through a pull request with green checks.
resource "github_repository_ruleset" "main_checks" {
  count = var.enable_rulesets ? 1 : 0

  name        = "main-checks"
  repository  = github_repository.this.name
  target      = "branch"
  enforcement = "active"

  conditions {
    ref_name {
      include = ["~DEFAULT_BRANCH"]
      exclude = []
    }
  }

  rules {
    deletion         = true
    non_fast_forward = true

    pull_request {
      required_approving_review_count = 0
    }

    required_status_checks {
      dynamic "required_check" {
        for_each = local.required_checks
        content {
          context = required_check.value
        }
      }
    }
  }
}

# Ruleset B: one approving review. GitHub does not let an author approve their
# own pull request and the owner is the only human here, so the owner may
# bypass this ruleset, on pull requests only. The effect: the agent's pull
# requests cannot merge without the owner's approval, and neither the agent
# nor any workflow can supply that approval.
resource "github_repository_ruleset" "main_approval" {
  count = var.enable_rulesets ? 1 : 0

  name        = "main-approval"
  repository  = github_repository.this.name
  target      = "branch"
  enforcement = "active"

  conditions {
    ref_name {
      include = ["~DEFAULT_BRANCH"]
      exclude = []
    }
  }

  bypass_actors {
    actor_id    = local.repository_admin_role_id
    actor_type  = "RepositoryRole"
    bypass_mode = "pull_request"
  }

  rules {
    pull_request {
      required_approving_review_count = 1
      # Workflows may open pull requests (see actions.tf), and the same GitHub
      # setting lets a workflow token approve them. Only a code owner's
      # approval counts here, and CODEOWNERS names the owner for every path.
      require_code_owner_review = true
      # The approval covers the commit that was read: a later push drops it.
      dismiss_stale_reviews_on_push = true
      require_last_push_approval    = true
    }
  }
}
