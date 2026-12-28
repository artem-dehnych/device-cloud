# Plans the stack against a mocked provider: no credentials, no GCP calls.
mock_provider "google" {}

variables {
  project_id            = "demo-project"
  nodes_service_account = "gke-nodes@demo-project.iam.gserviceaccount.com"
}

run "workload_identity_pool" {
  command = plan

  # GKE accepts only "<project>.svc.id.goog" and rejects anything else with a 400.
  assert {
    condition     = google_container_cluster.this.workload_identity_config[0].workload_pool == "demo-project.svc.id.goog"
    error_message = "workload_pool must be \"<project_id>.svc.id.goog\"."
  }
}
