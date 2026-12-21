# A network of its own, so that deleting the stack leaves nothing behind in
# the project's default network.
resource "google_compute_network" "this" {
  name                    = var.cluster_name
  auto_create_subnetworks = false
}

resource "google_compute_subnetwork" "this" {
  name          = var.cluster_name
  region        = var.region
  network       = google_compute_network.this.id
  ip_cidr_range = "10.10.0.0/20"

  secondary_ip_range {
    range_name    = "pods"
    ip_cidr_range = "10.20.0.0/16"
  }

  secondary_ip_range {
    range_name    = "services"
    ip_cidr_range = "10.30.0.0/20"
  }
}

# No Cloud NAT and no load balancer here on purpose: both bill by the hour.
# Nodes have public addresses for outbound traffic, and GKE's own firewall
# rules admit nothing from the internet to them.
