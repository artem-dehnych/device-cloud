variable "project_id" {
  description = "ID of the existing GCP project. Not created by Terraform."
  type        = string
}

variable "project_number" {
  description = "Number of the project. Passed in, not looked up, so that the first plan works before the Cloud Resource Manager API is enabled."
  type        = string
}

variable "billing_account_id" {
  description = "Billing account the project is linked to (XXXXXX-XXXXXX-XXXXXX). Kept out of the repository."
  type        = string
  sensitive   = true
}

variable "github_repository" {
  description = "GitHub repository allowed to authenticate, as owner/name."
  type        = string
}

variable "region" {
  description = "The only region this project uses; compute quotas are capped here."
  type        = string
  default     = "us-central1"
}

variable "budget_id" {
  description = "ID of the budget that was created by hand and is imported here."
  type        = string
}

variable "github_oidc_subject_prefix" {
  description = "Start of the OIDC token subject for this repository. Repositories with immutable subjects include the owner and repository IDs: repo:<owner>@<owner id>/<name>@<repository id>. Read it with: gh api repos/<owner>/<name>/actions/oidc/customization/sub"
  type        = string
}
