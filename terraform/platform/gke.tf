# Standard zonal cluster: the control plane of one zonal cluster per billing
# account is free, so the running cost is the two spot nodes.
resource "google_container_cluster" "this" {
  name     = var.cluster_name
  location = var.zone

  network    = google_compute_network.this.id
  subnetwork = google_compute_subnetwork.this.id

  ip_allocation_policy {
    cluster_secondary_range_name  = "pods"
    services_secondary_range_name = "services"
  }

  release_channel {
    channel = "REGULAR"
  }

  # Pods authenticate to Google APIs as Kubernetes service accounts, not with keys.
  workload_identity_config {
    workload_pool = "${var.project_id}.svc.id.goog"
  }

  # Spelled out so the CA certificate the outputs read is part of the
  # configuration (and so the plan says plainly: no client certificates).
  master_auth {
    client_certificate_config {
      issue_client_certificate = false
    }
  }

  # The cluster is created and destroyed for each demo run.
  deletion_protection = false

  # No default node pool: the nodes are the pool below. (GKE 1.36.4+ accepts
  # a cluster created with zero nodes; older versions needed a throwaway pool.)
  initial_node_count = 0
}

resource "google_container_node_pool" "spot" {
  name     = "spot"
  cluster  = google_container_cluster.this.name
  location = var.zone

  # Fixed size, no autoscaling: the cost ceiling is known in advance.
  node_count = 2

  node_config {
    machine_type    = "e2-medium"
    spot            = true
    disk_size_gb    = 30
    disk_type       = "pd-standard"
    service_account = var.nodes_service_account
    oauth_scopes    = ["https://www.googleapis.com/auth/cloud-platform"]

    workload_metadata_config {
      mode = "GKE_METADATA"
    }

    shielded_instance_config {
      enable_secure_boot          = true
      enable_integrity_monitoring = true
    }
  }

  management {
    auto_repair  = true
    auto_upgrade = true
  }
}
