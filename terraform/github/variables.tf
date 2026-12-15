variable "github_owner" {
  description = "GitHub account that owns the repository and is its only human reviewer."
  type        = string
}

variable "repository_name" {
  type    = string
  default = "device-cloud"
}

variable "tfstate_bucket" {
  description = "Bucket holding the bootstrap stack's state, whose outputs become Actions variables."
  type        = string
}

variable "enable_rulesets" {
  description = "Off for the very first push to main, on forever after."
  type        = bool
  default     = false
}

variable "claude_model" {
  description = "Model the coding agent runs on."
  type        = string
  default     = "claude-opus-5-5"
}

variable "gemini_model" {
  description = "Model the independent pull request reviewer runs on."
  type        = string
}

variable "billing_account_id" {
  description = "Billing account ID, exposed to the plan workflow as a secret. Kept out of the repository."
  type        = string
  sensitive   = true
}

variable "anthropic_organization_id" {
  description = "Claude Console organization UUID the agent's federation rule belongs to."
  type        = string
  default     = ""
}

variable "anthropic_federation_rule_id" {
  description = "Claude API workload identity federation rule (fdrl_...) that accepts the agent workflow."
  type        = string
  default     = ""
}

variable "anthropic_service_account_id" {
  description = "Claude Console service account (svac_...) the agent acts as."
  type        = string
  default     = ""
}
