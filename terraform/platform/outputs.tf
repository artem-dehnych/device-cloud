output "cluster_name" {
  value = google_container_cluster.this.name
}

output "cluster_endpoint" {
  description = "Address of the Kubernetes API server."
  value       = google_container_cluster.this.endpoint
}

output "cluster_ca_certificate" {
  description = "Base64-encoded public certificate of the cluster's CA."
  value       = google_container_cluster.this.master_auth[0].cluster_ca_certificate
}

output "registry_url" {
  description = "Prefix for image names: <registry_url>/<service>:<tag>."
  value       = "${var.region}-docker.pkg.dev/${var.project_id}/${google_artifact_registry_repository.this.repository_id}"
}
