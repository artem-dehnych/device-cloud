# The very first apply of this stack ran with local state, because the bucket
# did not exist yet; the state was then migrated here. To bootstrap a new
# project, comment this block out for the first apply.
terraform {
  backend "gcs" {
    prefix = "bootstrap"
  }
}
