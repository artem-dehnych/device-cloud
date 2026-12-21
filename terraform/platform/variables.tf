variable "project_id" {
  description = "GCP project that hosts the platform."
  type        = string
}

variable "region" {
  description = "Region of the network and the image registry."
  type        = string
  default     = "us-central1"
}

variable "zone" {
  description = "Zone of the cluster. One zone keeps the control plane free of charge."
  type        = string
  default     = "us-central1-a"
}

variable "cluster_name" {
  description = "Name of the GKE cluster, the network and the subnetwork."
  type        = string
  default     = "device-cloud"
}

variable "registry_name" {
  description = "Name of the Artifact Registry repository for the service images."
  type        = string
  default     = "device-cloud"
}

variable "nodes_service_account" {
  description = "Email of the service account the nodes run as. Created by the bootstrap stack."
  type        = string
}
