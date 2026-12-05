terraform {
  required_version = ">= 1.9"

  required_providers {
    github = {
      source  = "integrations/github"
      version = ">= 6.0"
    }
  }
}

# The token comes from the GITHUB_TOKEN environment variable and is never
# written to code or state:
#   GITHUB_TOKEN=$(gh auth token) terraform plan
# This stack is only ever applied from the owner's machine, so that no
# repository-admin token has to be stored in GitHub secrets.
provider "github" {
  owner = var.github_owner
}
