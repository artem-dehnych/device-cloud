# One replica with a small disk: enough for a demo, not a production database.
resource "kubernetes_service_v1" "mongodb" {
  metadata {
    name      = "mongodb"
    namespace = kubernetes_namespace_v1.this.metadata[0].name
  }

  spec {
    type     = "ClusterIP"
    selector = { "app.kubernetes.io/name" = "mongodb" }

    port {
      name        = "mongodb"
      port        = 27017
      target_port = "mongodb"
    }
  }
}

resource "kubernetes_stateful_set_v1" "mongodb" {
  metadata {
    name      = "mongodb"
    namespace = kubernetes_namespace_v1.this.metadata[0].name
    labels    = { "app.kubernetes.io/name" = "mongodb" }
  }

  spec {
    service_name = kubernetes_service_v1.mongodb.metadata[0].name
    replicas     = 1

    selector {
      match_labels = { "app.kubernetes.io/name" = "mongodb" }
    }

    template {
      metadata {
        labels = { "app.kubernetes.io/name" = "mongodb" }
      }

      spec {
        automount_service_account_token = false

        container {
          name  = "mongodb"
          image = "mongo:8"

          port {
            name           = "mongodb"
            container_port = 27017
          }

          env_from {
            secret_ref {
              name = kubernetes_secret_v1.mongodb.metadata[0].name
            }
          }

          volume_mount {
            name       = "data"
            mount_path = "/data/db"
          }

          readiness_probe {
            exec {
              command = ["mongosh", "--quiet", "--eval", "db.adminCommand('ping').ok"]
            }
            period_seconds  = 10
            timeout_seconds = 5
          }

          resources {
            requests = {
              cpu    = "100m"
              memory = "256Mi"
            }
            limits = {
              memory = "512Mi"
            }
          }
        }
      }
    }

    volume_claim_template {
      metadata {
        name = "data"
      }

      spec {
        access_modes       = ["ReadWriteOnce"]
        storage_class_name = "standard-rwo"

        resources {
          requests = {
            storage = "5Gi"
          }
        }
      }
    }
  }
}
