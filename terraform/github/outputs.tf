output "repository_url" {
  value = github_repository.this.html_url
}

output "ssh_clone_url" {
  value = github_repository.this.ssh_clone_url
}
