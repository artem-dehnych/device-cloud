terraform {
  required_version = ">= 1.9"

  required_providers {
    google = {
      source  = "hashicorp/google"
      version = ">= 6.0"
    }
  }
}

provider "google" {
  project = var.project_id
  region  = var.region

  # Budgets and quota preferences are billed against a "quota project";
  # with user credentials it has to be named explicitly.
  user_project_override = true
  billing_project       = var.project_id
}
