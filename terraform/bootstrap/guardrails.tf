# Cost guardrails. These were first created by hand and are imported, so that
# Terraform owns them from now on.

import {
  to = google_billing_budget.portfolio
  id = "billingAccounts/${var.billing_account_id}/budgets/${var.budget_id}"
}

resource "google_billing_budget" "portfolio" {
  billing_account = var.billing_account_id
  display_name    = "portfolio-budget"

  budget_filter {
    projects = ["projects/${var.project_number}"]
  }

  amount {
    specified_amount {
      currency_code = "USD"
      units         = "10"
    }
  }

  dynamic "threshold_rules" {
    for_each = [0.5, 0.9, 1.0]
    content {
      threshold_percent = threshold_rules.value
    }
  }
}

locals {
  quota_caps = {
    cpus-us-central1 = {
      quota_id   = "CPUS-per-project-region"
      dimensions = { region = var.region }
      value      = "8"
    }
    ips-us-central1 = {
      quota_id   = "IN-USE-ADDRESSES-per-project-region"
      dimensions = { region = var.region }
      value      = "4"
    }
    gpus-all-regions = {
      quota_id   = "GPUS-ALL-REGIONS-per-project"
      dimensions = {}
      value      = "0"
    }
  }
}

import {
  for_each = local.quota_caps
  to       = google_cloud_quotas_quota_preference.cap[each.key]
  id       = "projects/${var.project_id}/locations/global/quotaPreferences/${each.key}"
}

resource "google_cloud_quotas_quota_preference" "cap" {
  for_each = local.quota_caps

  parent     = "projects/${var.project_id}"
  name       = each.key
  service    = "compute.googleapis.com"
  quota_id   = each.value.quota_id
  dimensions = each.value.dimensions

  quota_config {
    preferred_value = each.value.value
  }

  # Creating these from scratch (not importing) lowers the default quota by
  # more than the API allows without an acknowledgement; add
  # ignore_safety_checks = "QUOTA_DECREASE_PERCENTAGE_TOO_HIGH" for that one apply.
}
