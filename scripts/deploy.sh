#!/usr/bin/env bash
# Releases one image tag to the cluster and proves it works. If the release
# does not become healthy, it puts the previous one back.
#
# Usage: scripts/deploy.sh <image-tag> [--fail-readiness]
#   --fail-readiness  release the same images with FAIL_READINESS=true on the
#                     api, so its new pods never become ready. For the
#                     rollback demonstration.
#
# Environment:
#   REGISTRY   image name prefix, e.g. us-central1-docker.pkg.dev/<project>/device-cloud
#   NAMESPACE  target namespace (default: device-cloud)
#
# kubectl must already point at the cluster.
# Exit code: 0 released; 1 failed, with one of these as the last line:
#   ROLLED BACK to revision <N>
#   FIRST RELEASE FAILED: nothing to roll back to
set -euo pipefail

if [ "$#" -lt 1 ] || [ "$#" -gt 2 ]; then
  echo "usage: $0 <image-tag> [--fail-readiness]" >&2
  exit 2
fi
TAG="$1"
FAIL_READINESS="false"
if [ "${2:-}" = "--fail-readiness" ]; then
  FAIL_READINESS="true"
elif [ -n "${2:-}" ]; then
  echo "unknown option: $2" >&2
  exit 2
fi
: "${REGISTRY:?REGISTRY is required}"
NAMESPACE="${NAMESPACE:-device-cloud}"
DEPLOYMENTS=(api telemetry simulator)
ROLLOUT_TIMEOUT="150s"
LOCAL_PORT=18080

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="$(mktemp -d)"
FORWARD_PID=""
# shellcheck disable=SC2329  # called by the trap below
cleanup() {
  if [ -n "$FORWARD_PID" ]; then kill "$FORWARD_PID" 2>/dev/null || true; fi
  rm -rf "$WORK"
}
trap cleanup EXIT

k() { kubectl --namespace "$NAMESPACE" "$@"; }

# Prints the deployment's revision number, or nothing if it does not exist.
revision() {
  k get deployment "$1" --ignore-not-found \
    --output 'jsonpath={.metadata.annotations.deployment\.kubernetes\.io/revision}'
}

wait_for_rollouts() {
  local name ok=0
  for name in "${DEPLOYMENTS[@]}"; do
    k rollout status "deployment/$name" --timeout "$ROLLOUT_TIMEOUT" || ok=1
  done
  return "$ok"
}

smoke() {
  local key
  key="$(k get secret app-secrets --output 'jsonpath={.data.API_KEY}' | base64 --decode)"
  # Keeps the key out of the workflow log.
  if [ -n "${GITHUB_ACTIONS:-}" ]; then echo "::add-mask::$key"; fi

  k port-forward service/api "$LOCAL_PORT:80" > /dev/null 2>&1 &
  FORWARD_PID=$!
  local result=0
  "$ROOT/scripts/smoke.sh" "http://localhost:$LOCAL_PORT" "$key" || result=1
  kill "$FORWARD_PID" 2>/dev/null || true
  FORWARD_PID=""
  return "$result"
}

# --- remember what is running now -------------------------------------------
# One variable per deployment, so the script also runs on the bash 3 of macOS.
# shellcheck disable=SC2034  # read through before()
BEFORE_api="$(revision api)"
# shellcheck disable=SC2034
BEFORE_telemetry="$(revision telemetry)"
# shellcheck disable=SC2034
BEFORE_simulator="$(revision simulator)"
before() {
  local var="BEFORE_$1"
  echo "${!var}"
}
echo "deploy: revisions before: api=${BEFORE_api:-none} telemetry=${BEFORE_telemetry:-none} simulator=${BEFORE_simulator:-none}"

# --- render and apply -----------------------------------------------------
cp -R "$ROOT/k8s/base" "$WORK/base"
mkdir "$WORK/release"
cat > "$WORK/release/kustomization.yaml" <<YAML
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization
namespace: $NAMESPACE
resources:
  - ../base
images:
  - name: api
    newName: $REGISTRY/api
    newTag: "$TAG"
  - name: telemetry
    newName: $REGISTRY/telemetry
    newTag: "$TAG"
  - name: simulator
    newName: $REGISTRY/simulator
    newTag: "$TAG"
patches:
  - target:
      kind: Deployment
      name: api
    patch: |-
      apiVersion: apps/v1
      kind: Deployment
      metadata:
        name: api
      spec:
        template:
          spec:
            containers:
              - name: api
                env:
                  - name: FAIL_READINESS
                    value: "$FAIL_READINESS"
YAML

echo "deploy: applying tag $TAG to namespace $NAMESPACE (FAIL_READINESS=$FAIL_READINESS)"
kubectl apply --kustomize "$WORK/release"

# --- verify -------------------------------------------------------------------
if wait_for_rollouts && smoke; then
  echo "deploy: RELEASED $TAG"
  exit 0
fi

# --- the release is not healthy ---------------------------------------------
echo "deploy: release $TAG is not healthy" >&2
k get pods --output wide >&2 || true
# Why a pod is not running: scheduling, image pulls, probes.
k get events --field-selector type=Warning --sort-by=.lastTimestamp >&2 || true
for name in api telemetry; do
  echo "--- last log lines of $name" >&2
  k logs "deployment/$name" --tail 30 >&2 || true
done

if [ -z "$BEFORE_api" ]; then
  echo "FIRST RELEASE FAILED: nothing to roll back to"
  exit 1
fi

# Only the deployments this release changed are put back; an untouched one
# would otherwise be sent to some older revision.
for name in "${DEPLOYMENTS[@]}"; do
  previous="$(before "$name")"
  if [ -n "$previous" ] && [ "$(revision "$name")" != "$previous" ]; then
    echo "deploy: rolling back $name to revision $previous"
    k rollout undo "deployment/$name" --to-revision "$previous"
  fi
done

if wait_for_rollouts && smoke; then
  echo "ROLLED BACK to revision $BEFORE_api"
else
  echo "deploy: the previous release is not healthy either" >&2
  echo "ROLLED BACK to revision $BEFORE_api, but it is NOT healthy"
fi
exit 1
