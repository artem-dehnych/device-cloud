output "workload_identity_provider" {
  description = "Full resource name of the provider, as google-github-actions/auth expects it."
  value       = google_iam_workload_identity_pool_provider.github.name
}

output "sa_gemini_email" {
  value = google_service_account.workflow["gemini"].email
}

output "sa_plan_email" {
  value = google_service_account.workflow["plan"].email
}

output "sa_deploy_email" {
  value = google_service_account.workflow["deploy"].email
}

output "sa_infra_email" {
  value = google_service_account.workflow["infra"].email
}

output "sa_nodes_email" {
  value = google_service_account.gke_nodes.email
}

output "tfstate_bucket" {
  value = google_storage_bucket.tfstate["main"].name
}

output "tfstate_cluster_bucket" {
  value = google_storage_bucket.tfstate["cluster"].name
}

output "project_id" {
  value = var.project_id
}

output "region" {
  value = var.region
}
