resource "kubernetes_service_v1" "rabbitmq" {
  metadata {
    name      = "rabbitmq"
    namespace = kubernetes_namespace_v1.this.metadata[0].name
  }

  spec {
    type     = "ClusterIP"
    selector = { "app.kubernetes.io/name" = "rabbitmq" }

    port {
      name        = "amqp"
      port        = 5672
      target_port = "amqp"
    }
  }
}

resource "kubernetes_stateful_set_v1" "rabbitmq" {
  metadata {
    name      = "rabbitmq"
    namespace = kubernetes_namespace_v1.this.metadata[0].name
    labels    = { "app.kubernetes.io/name" = "rabbitmq" }
  }

  spec {
    service_name = kubernetes_service_v1.rabbitmq.metadata[0].name
    replicas     = 1

    selector {
      match_labels = { "app.kubernetes.io/name" = "rabbitmq" }
    }

    template {
      metadata {
        labels = { "app.kubernetes.io/name" = "rabbitmq" }
      }

      spec {
        automount_service_account_token = false

        container {
          name  = "rabbitmq"
          image = "rabbitmq:4-management"

          port {
            name           = "amqp"
            container_port = 5672
          }

          env_from {
            secret_ref {
              name = kubernetes_secret_v1.rabbitmq.metadata[0].name
            }
          }

          volume_mount {
            name       = "data"
            mount_path = "/var/lib/rabbitmq"
          }

          readiness_probe {
            exec {
              command = ["rabbitmq-diagnostics", "-q", "ping"]
            }
            period_seconds  = 10
            timeout_seconds = 10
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
