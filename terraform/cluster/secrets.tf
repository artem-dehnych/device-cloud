# Generated here and never written to the repository or to GitHub. Letters
# and digits only, so the values need no escaping inside connection URLs.
resource "random_password" "api_key" {
  length  = 32
  special = false
}

resource "random_password" "mongodb" {
  length  = 32
  special = false
}

resource "random_password" "rabbitmq" {
  length  = 32
  special = false
}

locals {
  mongodb_user  = "app"
  rabbitmq_user = "app"
}

# What the application reads. The deployments in k8s/base refer to it by name.
resource "kubernetes_secret_v1" "app" {
  metadata {
    name      = "app-secrets"
    namespace = kubernetes_namespace_v1.this.metadata[0].name
  }

  data = {
    API_KEY      = random_password.api_key.result
    MONGODB_URI  = "mongodb://${local.mongodb_user}:${random_password.mongodb.result}@mongodb:27017/device-cloud?authSource=admin"
    RABBITMQ_URL = "amqp://${local.rabbitmq_user}:${random_password.rabbitmq.result}@rabbitmq:5672"
  }
}

# What the databases read to create their first user.
resource "kubernetes_secret_v1" "mongodb" {
  metadata {
    name      = "mongodb-auth"
    namespace = kubernetes_namespace_v1.this.metadata[0].name
  }

  data = {
    MONGO_INITDB_ROOT_USERNAME = local.mongodb_user
    MONGO_INITDB_ROOT_PASSWORD = random_password.mongodb.result
  }
}

resource "kubernetes_secret_v1" "rabbitmq" {
  metadata {
    name      = "rabbitmq-auth"
    namespace = kubernetes_namespace_v1.this.metadata[0].name
  }

  data = {
    RABBITMQ_DEFAULT_USER = local.rabbitmq_user
    RABBITMQ_DEFAULT_PASS = random_password.rabbitmq.result
  }
}
