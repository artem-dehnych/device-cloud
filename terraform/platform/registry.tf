resource "google_artifact_registry_repository" "this" {
  repository_id = var.registry_name
  location      = var.region
  format        = "DOCKER"
  description   = "Service images built by the deploy workflow"

  # Keep the ten newest versions of each image and delete the rest, so
  # storage does not grow with every deploy. A keep policy wins over a
  # delete policy.
  cleanup_policies {
    id     = "keep-recent"
    action = "KEEP"

    most_recent_versions {
      keep_count = 10
    }
  }

  cleanup_policies {
    id     = "delete-the-rest"
    action = "DELETE"

    condition {
      tag_state = "ANY"
    }
  }
}
