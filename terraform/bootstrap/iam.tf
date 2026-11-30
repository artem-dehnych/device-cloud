locals {
  # One identity per workflow file, each with the least it needs.
  workflow_identities = {
    gemini = {
      account_id   = "gh-gemini"
      display_name = "GitHub: Gemini pull request review"
      workflow     = "ai-review.yml"
      roles        = ["roles/aiplatform.user"]
    }
    plan = {
      account_id   = "gh-plan"
      display_name = "GitHub: terraform plan (read-only)"
      workflow     = "tf-plan.yml"
      roles        = ["roles/viewer"]
    }
    deploy = {
      account_id   = "gh-deploy"
      display_name = "GitHub: build and deploy application"
      workflow     = "deploy.yml"
      roles        = ["roles/artifactregistry.writer", "roles/container.developer"]
    }
    infra = {
      account_id   = "gh-infra"
      display_name = "GitHub: terraform apply for platform and cluster"
      workflow     = "infra.yml"
      roles = [
        "roles/artifactregistry.admin",
        "roles/compute.admin",
        "roles/container.admin",
        "roles/iam.serviceAccountUser",
      ]
    }
  }

  project_roles = merge([
    for key, identity in local.workflow_identities : {
      for role in identity.roles : "${key}:${role}" => { identity = key, role = role }
    }
  ]...)
}

resource "google_service_account" "workflow" {
  for_each = local.workflow_identities

  account_id   = each.value.account_id
  display_name = each.value.display_name

  depends_on = [google_project_service.enabled]
}

# Each service account can be impersonated only by its own workflow file on main.
resource "google_service_account_iam_member" "workflow" {
  for_each = local.workflow_identities

  service_account_id = google_service_account.workflow[each.key].name
  role               = "roles/iam.workloadIdentityUser"
  member = join("/", [
    "principalSet://iam.googleapis.com/${google_iam_workload_identity_pool.github.name}",
    "attribute.workflow",
    "${var.github_repository}/.github/workflows/${each.value.workflow}@refs/heads/main",
  ])
}

resource "google_project_iam_member" "workflow" {
  for_each = local.project_roles

  project = var.project_id
  role    = each.value.role
  member  = google_service_account.workflow[each.value.identity].member

  depends_on = [google_project_service.enabled]
}

# State access: plan reads the main bucket only; infra writes both.
resource "google_storage_bucket_iam_member" "plan_reads_main_state" {
  bucket = google_storage_bucket.tfstate["main"].name
  role   = "roles/storage.objectViewer"
  member = google_service_account.workflow["plan"].member
}

resource "google_storage_bucket_iam_member" "infra_writes_state" {
  for_each = google_storage_bucket.tfstate

  bucket = each.value.name
  role   = "roles/storage.objectAdmin"
  member = google_service_account.workflow["infra"].member
}

# Identity of the GKE nodes. Created here, not in the platform stack, so the
# identity that applies the platform stack does not need to manage IAM.
resource "google_service_account" "gke_nodes" {
  account_id   = "gke-nodes"
  display_name = "GKE nodes"

  depends_on = [google_project_service.enabled]
}

resource "google_project_iam_member" "gke_nodes" {
  for_each = toset([
    "roles/container.defaultNodeServiceAccount",
    "roles/artifactregistry.reader",
  ])

  project = var.project_id
  role    = each.value
  member  = google_service_account.gke_nodes.member

  depends_on = [google_project_service.enabled]
}
