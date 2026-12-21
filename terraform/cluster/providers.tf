provider "google" {
  project = var.project_id
  region  = var.region
}

# The cluster's address comes from the platform stack, which has to be
# applied first.
data "terraform_remote_state" "platform" {
  backend = "gcs"

  config = {
    bucket = var.tfstate_bucket
    prefix = "platform"
  }
}

# A short-lived token of whoever runs Terraform. No kubeconfig, no stored key.
data "google_client_config" "current" {}

provider "kubernetes" {
  host                   = "https://${data.terraform_remote_state.platform.outputs.cluster_endpoint}"
  token                  = data.google_client_config.current.access_token
  cluster_ca_certificate = base64decode(data.terraform_remote_state.platform.outputs.cluster_ca_certificate)
}
