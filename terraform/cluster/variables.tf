variable "project_id" {
  description = "GCP project that hosts the cluster."
  type        = string
}

variable "region" {
  type    = string
  default = "us-central1"
}

variable "tfstate_bucket" {
  description = "Bucket with the state of the platform stack, read for the cluster's address."
  type        = string
}

variable "namespace" {
  description = "Namespace of the application and its databases."
  type        = string
  default     = "device-cloud"
}
