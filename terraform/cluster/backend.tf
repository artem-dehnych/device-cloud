# This state holds the generated passwords in plain text, so it lives in a
# bucket of its own that the plan identity used by CI cannot read.
terraform {
  backend "gcs" {
    prefix = "cluster"
  }
}
